// Pip's Homestead: THE step table for cutscenes ("pip-cutscene", creator PLAN §21.2 / §21.3, phase C22). One file, the
// single source: every step kind with its family, its lane on the timeline, its arguments (type, default, choices), what
// it "ends when" by default, its plain sentence ("{who} walks to {to}"), its manual anchor and its checks. The scene
// player (shared/village-scene-player.js) implements one function per kind; the format module
// (tools/creator/shared/formats/cutscene.mjs), the manual's step library (tools/creator/docs/scene-steps.md, generated
// from this table) and later the Scenes workspace and the AI's schema all read it. A new step kind = one entry here and
// one function in the player (the tests check both sides match).
// Isomorphic: a plain script in the game (Village.SceneSteps) and a CommonJS module for Node.
//   SceneSteps.STEPS (kind → def) · FAMILIES · TYPES · RULES (a scene's rules, with defaults) · TRIGGERS (trigger kinds)
//   SceneSteps.validate(doc) → [{ level, path, msg }] · normalise(doc) · sentence(step) · walk(steps, fn) · LIMITS
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) { const V = root.Village = root.Village || {}; V.SceneSteps = api; }
})(typeof window !== "undefined" ? window : typeof globalThis !== "undefined" ? globalThis : null, function () {
  "use strict";
  const FORMAT = "pip-cutscene", VERSION = 1;
  const DIRS = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"];
  const LIMITS = { actors: 10, steps: 400, warnSteps: 200, wait: 20, maxWait: 120, loopCap: 50, choices: [2, 4] };
  // the families, in the manual's order (their lane colours are the Scenes workspace's, §21.10)
  const FAMILIES = [
    { id: "movement", label: "Movement", about: "Walking, running and following through the yard and the house: doors open on the way, the stairs change floors." },
    { id: "body", label: "Body", about: "Facing, looking, acts and animations, using things, items changing hands, sitting and lying down." },
    { id: "talk", label: "Talking", about: "Speech bubbles, recorded lines, thoughts, conversations, emotes and expressions." },
    { id: "actors", label: "Actors", about: "Jumps, sleep, spawning and despawning, teleports and outfits." },
    { id: "world", label: "World state", about: "Doors, lamps, fires, flags, rewards, episode beats, moments and the hand-made scenes." },
    { id: "camera", label: "Camera", about: "Pans, follows, framing, whole-pixel zoom (1× or 2×), shake and the letterbox. The camera always comes back to Pip at the end." },
    { id: "look", label: "Look and sound", about: "Fades, flashes, lightning, tints, music and sound cues, weather, the time of day and on-screen titles." },
    { id: "control", label: "Control", about: "Waits (every one with a timeout), together groups, branches, choices, loops, calls, checkpoints, endings, and handing control back to the player." },
  ];
  // argument types: how each is checked and shown
  const TYPES = {
    who: "a cast role, \"pip\", or a family member (mom, grandpip, biscuit, patches, soot)",
    whos: "one actor, a list of them, or \"all\"",
    target: "where: { spot } · { obj, side } · { actor, offset: [dx, dy] } · { mark } · { x, y, floor }",
    targets: "a list of targets",
    seconds: "seconds (a number)", num: "a number", int: "a whole number", bool: "true or false", text: "text",
    enum: "one of the listed choices", dir: "a direction: S, SE, E, NE, N, NW, W, SW", color: "a colour (#rrggbb)",
    item: "an item kind (apple, pieSlice, pebble…)", flag: "a flag name", cond: "a condition: { flag } · { not } · { item } · { style } · { chance } · { phase } · { all: […] } · { any: […] }",
    steps: "a list of steps", arms: "named lists of steps: { success, partial, fail } (a quick-time event's results)", choices: "the answers: [{ text, steps }]", lines: "lines: [{ who, text }]",
    roles: "who plays each role of a group action: { <role>: \"pip\" | a cast role | a family member | \"stand-in:adult\" … } (roles left out keep who it was made with)",
    scene: "a cutscene id", legacy: "a hand-made scene: bedroomStorm, letter, sword, morning, treasure, or moment:<id>",
  };
  const P = (type, o = {}) => ({ type, ...o });
  const WHO = P("who", { req: true }), TO = P("target", { req: true });
  const WAIT = P("seconds", { def: LIMITS.wait, about: "how long before it gives up and carries on (puts the actor there)" });
  const S = {};
  const add = (kind, family, lane, ends, sentence, params, about, extra = {}) => { S[kind] = { kind, family, lane, ends, sentence, params, about, anchor: "step-" + kind.toLowerCase(), ...extra }; };

  // ---- movement
  for (const [k, gait] of [["walk", "walks"], ["run", "runs"], ["trot", "trots"], ["sneak", "sneaks"]]) add(k, "movement", "actor", "arrive", `{who} ${gait} to {to}`,
    { who: WHO, to: TO, face: P("dir"), act: P("text", { about: "the walking act, if not their usual one (tiptoe, grumbleWalk…)" }), speed: P("num", { about: "how fast (px a second at the game's scale; their own pace if not given)" }), timeout: WAIT },
    `${k === "walk" ? "Walks" : k === "run" ? "Runs" : k === "trot" ? "Trots" : "Sneaks"} there by the same routes the family uses: round everything in the yard (the nav map), through the house's doors (they open on the way) and up or down the stairs (the floor changes at the top). Pip is steered the same way (his controls stay locked). Ends when they arrive; on the timeout they're put there.`);
  add("follow", "movement", "actor", "time", "{who} follows {target} for {dur} s", { who: WHO, target: P("who", { req: true }), dur: P("seconds", { def: 4 }), side: P("enum", { values: ["right", "left", "behind"], def: "right" }) },
    "Walks beside someone (as Mom walks Pip in out of the storm): a step to the side and half a step behind, for a while.");
  add("goIn", "movement", "actor", "arrive", "{who} goes into the house", { who: WHO, timeout: WAIT }, "Walks to the front door and in (the door opens and latches). Pip goes in the same way.");
  add("comeOut", "movement", "actor", "arrive", "{who} comes out of the house", { who: WHO, timeout: WAIT }, "Comes out of the front door onto the porch.");
  add("teleport", "actors", "actor", "now", "{who} appears at {to}", { who: WHO, to: TO, face: P("dir"), fade: P("bool", { def: false }) },
    "Puts an actor somewhere at once (a cut; with fade: behind a quick fade). Indoors and out, any floor.");
  add("turn", "movement", "actor", "now", "{who} turns to face {dir}", { who: WHO, dir: P("dir", { req: true }) }, "Turns on the spot.");

  // ---- body
  add("face", "body", "actor", "now", "{who} faces {target}", { who: P("whos", { req: true }), target: P("target"), dir: P("dir"), keep: P("bool", { def: false, about: "keep facing it while they stand (watching someone walk by)" }) },
    "Turns toward a target or a direction. With keep, they keep turning to it until another face step (Pip watching Mom).", { check: (s, c, p) => { if (!s.target && !s.dir) c.err(p, "needs a target or a dir"); } });
  add("lookAt", "body", "actor", "now", "{who} looks at {target}", { who: P("whos", { req: true }), target: TO }, "Head and eyes only (the body stays as it is; in this version the same as a turn for the family's rigs).");
  add("act", "body", "actor", "act", "{who} does \"{act}\"", { who: WHO, act: P("text", { req: true }), dur: P("seconds"), times: P("int", { def: 1 }), loop: P("bool", { def: false }) },
    "Plays an act by name: the family's (wave, clap, laugh, call, lightLantern, sweep…), Biscuit's and the cats' (bark, hop, sniff…), Pip's moves from Pip.Anims (flex, pat, whistle…). Once, n times, for a time, or looping (it ends with the scene). Ends when the act ends.");
  add("group", "body", "actor", "act", "a group action \"{anim}\" plays", { anim: P("text", { req: true, about: "the group action's id (assets/scenes/<id>.json, made in the Action Studio's Group mode)" }), cast: P("roles"), at: P("target", { about: "where the group stands (its anchor); round Pip if left out" }), heading: P("dir", { about: "the whole group turned as one (S: as it was made)" }), walk: P("bool", { def: true, about: "false: everyone is put on their spot at once (a cut) instead of walking there" }), timeout: WAIT },
    "Plays a group action (a scene animation, creator C18): every actor walks to their spot round the anchor (stand-ins appear there), they play it together from its own frames (contacts meeting in both styles), then they're let go where it ends. Outdoors. Ends when it's over.");
  add("use", "body", "actor", "act", "{who} uses {obj}", { who: WHO, obj: P("text", { req: true }), act: P("text"), lamp: P("enum", { values: ["on", "off"] }), fire: P("enum", { values: ["light", "addLog", "stoke", "bank", "putOut", "tend"] }), door: P("enum", { values: ["open", "close"] }), dur: P("seconds", { def: 1.2 }) },
    "Uses an object: the actor faces it and does its use act (reach, poke…), and its state changes (a lamp lit or out, the fire lit or stoked, a door open or shut). An object with interactions (made in the Action Studio's Objects mode, creator C19: the yo-yo, the corn broom…) plays its own use or work animation with the object in hand (act: one of its uses by id), in both styles.");
  add("pickUp", "body", "actor", "now", "{who} picks up {item}", { who: WHO, item: P("item", { req: true }) }, "Takes a thing in hand (the family: what they hold; Pip: into his satchel).");
  add("putDown", "body", "actor", "now", "{who} puts down what they hold", { who: WHO }, "Empties their hands (Pip: nothing happens to his satchel).");
  add("give", "body", "actor", "now", "{who} gives {item} to {to}", { who: WHO, to: P("who", { req: true }), item: P("item", { req: true }) },
    "One actor hands a thing to another (to Pip: it goes into his satchel; from Pip: it leaves it).");
  add("take", "body", "actor", "now", "{who} takes {item} from {from}", { who: WHO, from: P("who", { req: true }), item: P("item", { req: true }) }, "The other way round from give.");
  add("sit", "body", "actor", "now", "{who} sits down", { who: WHO, at: P("target") }, "Sits (at a seat spot indoors: the armchair, the rocker, a place at the table; outdoors where they stand).");
  add("stand", "body", "actor", "now", "{who} stands up", { who: WHO }, "Gets up out of a chair or off the floor.");
  add("sleep", "actors", "actor", "now", "{who} falls asleep", { who: WHO }, "Dozes off where they are (a nap act and the sleepy face; Pip lies down to sleep).");
  add("wake", "actors", "actor", "now", "{who} wakes up", { who: WHO }, "Wakes up.");
  add("jump", "actors", "actor", "act", "{who} jumps {times} times", { who: WHO, times: P("int", { def: 1 }) },
    "Jumps up and down (Pip: his real jump, one after another; Biscuit and the cats: a hop; Mom and GrandPip: a little bounce). Ends after the last landing.");

  // ---- talking
  add("say", "talk", "talk", "line", "{who}: \"{text}\"", { who: WHO, text: P("text", { req: true }), mood: P("enum", { values: ["neutral", "happy", "sad", "excited", "surprised", "tired", "angry"], def: "neutral" }), dur: P("seconds"), pick: P("any", { about: "lines to choose from at random each time it plays (text shows the first)" }) },
    "A speech bubble. A recorded line with the same words plays itself (shared/village-voices.js); else the chirp voice. Ends when the line's time is up (its recording's length, or the bubble's reading time). With pick, one of those lines is said at random.",
    { check: (s, c, p) => { if (s.pick != null && !(Array.isArray(s.pick) && s.pick.length && s.pick.every((x) => typeof x === "string" && x))) c.err(p + ".pick", "should be a list of lines"); } });
  add("think", "talk", "talk", "line", "{who} thinks \"{text}\"", { who: WHO, text: P("text", { req: true }), dur: P("seconds") }, "A thought bubble: no voice.");
  add("shout", "talk", "talk", "line", "{who} shouts \"{text}\"", { who: WHO, text: P("text", { req: true }) }, "A line called out loud (heard further).");
  add("conversation", "talk", "talk", "line", "a conversation ({n} lines)", { lines: P("lines", { req: true }) }, "Several lines back and forth, each waiting for the one before.");
  add("emote", "talk", "talk", "time", "{who} shows {emote}", { who: WHO, emote: P("enum", { req: true, values: ["heart", "heart1", "!", "?", "sweat", "zzz", "note", "sparkle", "anger"] }) }, "A little sign over their head (hearts, one big heart with its sound (heart1), !, ?, a sweat drop, zzz, music notes…).");
  add("expression", "talk", "talk", "now", "{who} looks {face}", { who: WHO, face: P("enum", { req: true, values: ["neutral", "smile", "happy", "sad", "surprised", "angry", "sleep", "excited", "tired"] }) }, "Changes their face (Pip: his mood).");

  // ---- actors (more: jump, sleep, wake, teleport above)
  add("spawn", "actors", "actor", "now", "{who} appears at {at}", { who: WHO, at: P("target") }, "Brings a family member or one of your cast (a ch_… character) on stage (visible, at a spot).");
  add("despawn", "actors", "actor", "now", "{who} leaves the scene", { who: WHO }, "Takes an actor off stage (hidden indoors; their life puts them back after the scene).");
  add("outfit", "actors", "actor", "now", "{who} wears {item}", { who: WHO, item: P("item", { req: true }), keep: P("bool", { def: false }) }, "Puts on a piece of clothing (Pip's wardrobe); taken off again after the scene unless keep.");

  // ---- world
  add("door", "world", "world", "now", "the {door} door {state}", { door: P("text", { req: true, about: "front, or an indoor door's id (kitchen, gpRoom, washroom…)" }), state: P("enum", { values: ["open", "close"], def: "open" }), hold: P("seconds", { def: 6 }) }, "Opens or shuts a door (the front door, or a door in the house; a held door swings shut after).");
  add("lamp", "world", "world", "now", "the {lamp} lamp goes {state}", { lamp: P("text", { req: true, about: "hall, parlor, mantel, kitchen, dining, desk, pipCandle…" }), state: P("enum", { values: ["on", "off"], def: "on" }), hold: P("seconds", { def: 900 }) }, "Lights or puts out a lamp (it stays that way a while, as when Pip does it).");
  add("fire", "world", "world", "now", "the {fire} fire: {action}", { fire: P("text", { def: "hearth" }), action: P("enum", { values: ["light", "addLog", "stoke", "bank", "putOut", "tend"], def: "light" }) }, "The hearth or the cookstove (Village.Fire).");
  add("flag", "world", "world", "now", "set {flag}", { flag: P("flag", { req: true }), value: P("any", { def: true }), saved: P("bool", { def: true, about: "kept in the save (else for this session only, vil.flags)" }) }, "Sets (or with value false clears) a story flag.");
  add("reward", "world", "world", "now", "Pip gets {item}", { item: P("item"), n: P("int", { def: 1 }), xp: P("int") }, "Gives Pip something: items into his satchel (at his feet if it's full), XP on his character sheet.");
  add("beat", "world", "world", "now", "the episode reaches {beat}", { beat: P("text", { req: true }) }, "An episode beat (game.episodes.beat).");
  add("moment", "world", "world", "now", "the {moment} moment starts", { moment: P("text", { req: true }) }, "Starts one of the family's moments (vil.trigger: pie, banjo, chat…) after the scene; it waits for the stage.");
  add("legacy", "world", "world", "end", "the hand-made scene {scene} plays", { scene: P("legacy", { req: true }), from: P("text", { about: "where to start it if it isn't playing yet: one of its beats (the letter's strike, the bedroom's rolled…); its start if not given" }), until: P("text", { about: "the beat to wait for (its end if not given): the next step runs from there while it plays on" }), est: P("seconds", { about: "about how long it takes (the preview and the timeline only)" }), timeout: P("seconds", { def: 120, about: "how long before it gives up waiting (at most 600)" }) },
    "Runs a hand-made scene (the bedroom storm, the letter, the sword moment, the morning after, the treasure maps, a moment) and waits for it to end, or for one of its beats. Started from a beat when it isn't playing yet (test play from that step); already playing, it just waits. In test play it runs in the Cutscenes player's sandbox (the save untouched).",
    { check: (s, c, p) => { if (s.timeout != null && s.timeout > 600) c.err(p + ".timeout", "is over 600 s"); } });
  // the family's own props and habits, as the hand-written moments use them (creator C27: a moment written again as data)
  add("prop", "world", "world", "time", "the {prop}: {action}", { prop: P("enum", { req: true, values: ["laundry", "basket", "quilt"] }), action: P("enum", { req: true, values: ["fresh", "hang", "down", "up", "on", "off"] }), who: P("who", { about: "basket: who sets it down or picks it up" }), dur: P("seconds", { def: 1.6, about: "hang: how long the step takes" }), rise: P("seconds", { def: 1.4, about: "hang: how long the piece takes to pin up" }) },
    "The yard's props: the washing (fresh: a new wash on the line if it's empty, or all hung and a coin comes up heads; hang: the piece the loop is on goes up), Mom's laundry basket (down beside who, or up into their hands), GrandPip's quilt (on his lap, or off).",
    { check: (s, c, p) => { const ok = { laundry: ["fresh", "hang"], basket: ["down", "up"], quilt: ["on", "off"] }[s.prop]; if (ok && !ok.includes(s.action)) c.err(p + ".action", `the ${s.prop} can ${ok.join(" or ")}`); if (s.prop === "basket" && !s.who) c.err(p + ".who", "is needed for the basket"); } });
  add("routine", "body", "actor", "act", "{who}: {routine}", { who: WHO, routine: P("enum", { req: true, values: ["sigh", "mannerism", "jig"] }), mood: P("enum", { values: ["smile", "happy", "tired", "sad"], def: "smile", about: "sigh: the face" }) },
    "One of the family's little habits, as their own code does it: a contented sigh (their own sound), one of Mom's busy-worker mannerisms (a wipe of the brow, dusting her hands, now and then a word: Mom's), or Mom's jig if GrandPip's banjo is going (and the laugh after: Mom's).");

  // ---- camera
  add("camera", "camera", "camera", "time", "the camera {mode}s {to}", { mode: P("enum", { req: true, values: ["pan", "cut", "follow", "frame", "pip"] }), to: P("target"), who: P("whos"), dur: P("seconds", { def: 1.5 }) },
    "pan: eases to a target · cut: jumps there · follow: stays on an actor · frame: keeps two or more actors in view · pip: back to Pip (eased). Every scene ends with the camera back on Pip, skipped or not.",
    { check: (s, c, p) => { if ((s.mode === "pan" || s.mode === "cut") && !s.to) c.err(p, "a pan or cut needs to"); if ((s.mode === "follow" || s.mode === "frame") && !s.who) c.err(p, "follow and frame need who"); } });
  add("zoom", "camera", "camera", "time", "zoom {level}×", { level: P("enum", { values: [1, 2], def: 2 }), dur: P("seconds", { def: 0 }) }, "Whole-pixel zoom only (1× or 2×, decision O40).");
  add("shake", "camera", "camera", "time", "the screen shakes", { strength: P("num", { def: 2 }), dur: P("seconds", { def: 0.6 }) }, "Shakes the picture (none at all with reduced motion).");
  add("letterbox", "camera", "camera", "time", "letterbox {on}", { on: P("bool", { def: true }), dur: P("seconds", { def: 0.5 }) }, "The black bars top and bottom.");

  // ---- look and sound
  add("fade", "look", "fx", "time", "fade {dir} ({color})", { dir: P("enum", { values: ["out", "in"], def: "out" }), color: P("color", { def: "#000000" }), dur: P("seconds", { def: 0.8 }) }, "Fades to a colour (out) or back from it (in).");
  add("flash", "look", "fx", "time", "a flash", { color: P("color", { def: "#ffffff" }), dur: P("seconds", { def: 0.35 }) }, "A quick flash of colour.");
  add("lightning", "look", "fx", "time", "lightning", { thunder: P("bool", { def: true }), delay: P("seconds", { def: 0.6 }) }, "The flash, a bolt across the sky and thunder after (as the storm makes them).");
  add("tint", "look", "fx", "time", "tint {color}", { color: P("color", { def: "#1a2050" }), amount: P("num", { def: 0.3 }), vignette: P("num", { def: 0 }), dur: P("seconds", { def: 0.8 }) }, "Washes the picture with a colour (0 = off) and an optional vignette.");
  add("music", "look", "sound", "now", "music: {action}", { action: P("enum", { values: ["theme", "stop", "duck"], def: "theme" }), notes: P("int", { def: 16 }) }, "The scene's music on the cutscene bus: the theme on the music box, stop, or duck it under lines.");
  add("sound", "look", "sound", "now", "the sound \"{name}\"", { name: P("text", { req: true }), k: P("num", { def: 1 }), at: P("target") }, "Any sound effect by its name (sounds.json, or the synth's): heard even while the farm is hushed.");
  add("weather", "look", "fx", "now", "the weather turns {kind}", { kind: P("enum", { values: ["auto", "clear", "partly", "cloudy", "fog", "drizzle", "rain", "storm", "snow", "windy"], req: true }), keep: P("bool", { def: false }) }, "Sets the weather (it eases in); back to what it was after the scene unless keep.");
  add("time", "look", "fx", "now", "the time becomes {at}", { at: P("any", { req: true, about: "dawn, day, dusk, night, auto, or an hour (0–24)" }), keep: P("bool", { def: false }) }, "Sets the time of day (held while the scene plays); back after unless keep.");
  add("title", "look", "fx", "time", "on screen: \"{text}\"", { text: P("text", { req: true }), kind: P("enum", { values: ["title", "caption", "chapter"], def: "title" }), dur: P("seconds", { def: 2.5 }) }, "Text on the screen: a title card, a caption at the bottom, or a chapter name.");

  // ---- control
  add("wait", "control", "control", "time", "wait {dur} s", { dur: P("seconds", { req: true }) }, "Waits a while (on the wall clock).");
  add("waitUntil", "control", "control", "cond", "wait until {until}", { until: P("enum", { req: true, values: ["arrive", "actEnd", "lineEnd", "flag", "area", "input", "cond"] }), who: P("who"), at: P("target"), flag: P("flag"), area: P("any"), if: P("cond", { about: "cond: the condition to wait for" }), prompt: P("text", { def: "Press E to continue" }), timeout: WAIT },
    "Waits for something: an actor arriving, an act or a line ending, a flag, someone in an area, or the player pressing a key (E, Enter or Space). Every wait has a timeout (20 s if not given, never more than 120): it logs a warning and carries on, so a scene can never hang the game.",
    { check: (s, c, p) => { if (s.timeout == null) c.warn(p + ".timeout", "is missing: 20 s is used"); if (s.timeout > LIMITS.maxWait) c.err(p + ".timeout", `is over ${LIMITS.maxWait} s`); if (["arrive", "actEnd", "lineEnd"].includes(s.until) && !s.who) c.err(p + ".who", "is needed for " + s.until); if (s.until === "flag" && !s.flag) c.err(p + ".flag", "is needed"); if (s.until === "arrive" && !s.at) c.err(p + ".at", "is needed"); if (s.until === "cond" && !s.if) c.err(p + ".if", "is needed"); } });
  add("together", "control", "control", "join", "at the same time ({join})", { steps: P("steps", { req: true }), join: P("any", { def: "all", about: "all · any · or the id of the step to wait for" }) },
    "Runs its steps at the same time; ends when all of them end (all), the first one ends (any), or the named one ends. A step inside can start later with after (seconds).");
  add("branch", "control", "control", "join", "if {if}", { if: P("cond", { req: true }), then: P("steps", { def: [] }), else: P("steps", { def: [] }) }, "Takes one arm by a condition (a flag, an item in the satchel, the style, a chance…) and rejoins after it.");
  add("choice", "control", "control", "input", "Pip chooses ({n} answers)", { prompt: P("text"), choices: P("choices", { req: true }), default: P("int", { def: 0 }), timeout: P("seconds", { def: 30 }) },
    "A parchment box with 2–4 answers (arrows or 1–4, then Enter or E); each answer is an arm. Esc, a skip or the timeout takes the default answer.",
    { check: (s, c, p) => { const n = Array.isArray(s.choices) ? s.choices.length : 0; if (n < 2 || n > 4) c.err(p + ".choices", "needs 2 to 4 answers"); } });
  add("loop", "control", "control", "join", "repeat {times} times", { steps: P("steps", { req: true }), times: P("int", { def: 2 }), until: P("cond"), cap: P("int", { def: 10 }), over: P("enum", { values: ["laundry"], about: "once for each piece of washing still to hang (a target { piece: true } is that piece)" }) },
    `Repeats its steps n times, or until a condition holds (at most cap times, never more than ${LIMITS.loopCap}). With over, once for each piece of the washing still to hang.`);
  add("call", "control", "control", "end", "play the scene {scene}", { scene: P("scene", { req: true }) }, "Plays another cutscene's steps right here (its cast must be in this one's).");
  add("checkpoint", "control", "control", "now", "checkpoint", {}, "A resume point: with rules.onReload \"checkpoint\", a reload starts the scene again from here next time.");
  add("end", "control", "control", "now", "the scene ends ({outcome})", { outcome: P("text", { def: "end" }) }, "Ends the scene now with a named outcome (its outcomes block says what that gives; other scenes can trigger on it).");
  add("control", "control", "control", "now", "the player {on}", { on: P("bool", { def: true, about: "true: the player has Pip back; false: locked again" }) },
    "Hands Pip's controls back to the player (\"walk to the door yourself\") or takes them again (decision O34). Use a waitUntil with a timeout after it.");

  // ---- quick-time events (PLAN §21.7, phase C24): ONE step kind, "qte", with seven kinds of prompt. The engine and the
  // prompts are shared/village-scene-qte.js; the kinds, their arguments and defaults, the difficulty presets and the
  // player's accessibility modes live HERE (the single source: the player, the editor, the manual and the AI read them).
  // Input is by ACTION NAME (the game's bindings: remapped keys and controllers just work), never raw keys.
  const QTE_ACTIONS = ["interact", "attack", "jump", "dash", "talk", "drop"];
  const QTE_DIRS = ["up", "down", "left", "right"];
  const QTE_RESULTS = ["success", "partial", "fail"];
  const QTE = {
    // kind: what the player does, the arguments it reads (with its defaults), which results it can give
    press: { label: "Press", does: "press one button before the ring runs out", args: { action: "interact", window: 2.5, grace: 0.6 }, results: QTE_RESULTS,
      about: "One button inside the window (the quilt-stitch ring). Pressed in time: success. Pressed just after the ring is gone (the grace): almost. Not at all: fail." },
    mash: { label: "Mash", does: "press as many times as you can", args: { action: "interact", goal: 12, partial: 8, window: 3.5 }, results: QTE_RESULTS,
      about: "As many presses as you can before the time is up: the pie-crust meter fills. The goal reached: success (it ends at once). The partial mark: almost. Less: fail. With the player's \"hold instead of mash\" setting it becomes a hold." },
    hold: { label: "Hold", does: "hold the button (and let go in the zone)", args: { action: "interact", hold: 1.2, partial: 0.6, window: 4 }, results: QTE_RESULTS,
      about: "Hold the button down: the honey jar fills. Full: success. At least the partial share (0–1) when the time is up: almost. With a zone ([from, to] seconds held), let go inside it: success; close to it: almost; too early or far too late: fail." },
    sequence: { label: "Timed taps", does: "tap in time with the beats", args: { beats: ["interact", "interact", "jump"], beat: 0.7, tol: 0.22 }, results: QTE_RESULTS,
      about: "A short rhythm: each beat slides along the line to the peg; tap its button as it gets there (within the tolerance). Every beat hit: success. At least the partial number (half if not given): almost. Fewer: fail. beats: a list of action names (one every beat seconds) or [{ action, at }] (at: seconds)." },
    direction: { label: "Directions", does: "push the shown directions in order", args: { dirs: ["left", "up", "right"], window: 4 }, results: QTE_RESULTS,
      about: "The signpost points; push that way (WASD, the arrows, the stick or the d-pad: whatever the player uses). All of them in order: success. At least the partial number (half if not given): almost. A wrong push is ignored when gentle; it counts as a miss when normal or tricky." },
    target: { label: "Target", does: "hit the moving bullseye", args: { action: "interact", path: [{ x: 0.3, y: 0.45 }, { x: 0.7, y: 0.4 }], size: 0.09, speed: 0.25, hits: 1, window: 5 }, results: QTE_RESULTS,
      about: "A crayon bullseye moves along its path (points in screen fractions, 0–1). Click it with the mouse or tap it; with keys or a controller steer the reticle and press the action. Enough hits: success. A hit short of the number, or a near miss: almost. Nothing close: fail." },
    needle: { label: "Needle", does: "stop the swinging needle in the sweet spot", args: { action: "interact", zone: 0.22, at: 0.5, speed: 0.8, window: 6 }, results: QTE_RESULTS,
      about: "A needle swings across the dial (the lockpick dial's minigame); press to stop it. In the sweet spot (zone: its width, 0–1, centred on at): success. Just outside it: almost. Elsewhere, or no press in time: fail. One press decides." },
  };
  // the author's difficulty presets: how the windows, goals, tolerances, zones and speeds scale (gentle is the default, O38)
  const QTE_DIFFICULTY = {
    gentle: { window: 1.35, goal: 0.8, tol: 1.5, zone: 1.4, speed: 0.8, size: 1.3 },
    normal: { window: 1, goal: 1, tol: 1, zone: 1, speed: 1, size: 1 },
    tricky: { window: 0.8, goal: 1.2, tol: 0.75, zone: 0.75, speed: 1.2, size: 0.8 },
  };
  // the player's own setting (Settings → Quick-time events, decision O38), on top of the author's preset
  const QTE_MODES = {
    normal: { label: "Normal", about: "As the scene was made (gentle by default)." },
    relaxed: { label: "Relaxed", about: "Wider windows, fewer presses to mash, slower needles and targets, bigger bullseyes.", scale: { window: 1.6, goal: 0.65, tol: 1.6, zone: 1.4, speed: 0.6, size: 1.4 } },
    auto: { label: "Auto", about: "They succeed on their own (the prompt shows for a moment, then \"Nice!\")." },
  };
  const QTE_OPTIONS = {
    qteHold: { label: "Hold instead of mash", about: "A mash becomes a hold: keep the button down instead of pressing it over and over." },
    qteLong: { label: "Longer windows", about: "Every quick-time event gives half as much time again." },
    qteSound: { label: "A sound with every prompt", about: "A little cue when a prompt appears, and with each result.", def: true },
  };
  const QTE_ARGS = ["action", "window", "grace", "goal", "partial", "hold", "zone", "beats", "beat", "tol", "dirs", "path", "size", "speed", "hits", "at"];
  add("qte", "control", "control", "input", "quick-time event: {kind} \"{label}\"", {
    kind: P("enum", { req: true, values: Object.keys(QTE), about: "press · mash · hold · sequence (timed taps) · direction · target · needle" }),
    label: P("text", { about: "the words on the parchment label (\"Catch him!\")" }),
    action: P("enum", { values: QTE_ACTIONS, about: "the button by its action name (interact = E / B, jump = Space / A…): the player's own binding is shown and used" }),
    difficulty: P("enum", { values: Object.keys(QTE_DIFFICULTY), def: "gentle", about: "the author's preset: gentle (the default), normal or tricky" }),
    window: P("seconds", { about: "how long the prompt gives (each kind has its own default)" }),
    grace: P("seconds", { about: "press: a little extra after the ring that still counts as almost" }),
    goal: P("int", { about: "mash: presses for success" }), partial: P("num", { about: "mash: presses for almost · hold: the share filled (0–1) · sequence / direction: hits for almost" }),
    hold: P("seconds", { about: "hold: how long to hold for success" }), zone: P("any", { about: "hold: [from, to] seconds held to let go in · needle: the sweet spot's width (0–1)" }),
    beats: P("any", { about: "sequence: action names (one every beat) or [{ action, at }]" }), beat: P("seconds", { about: "sequence: the time between beats" }), tol: P("seconds", { about: "sequence: how early or late a tap may be" }),
    dirs: P("any", { about: "direction: the directions in order (up, down, left, right)" }),
    path: P("any", { about: "target: the bullseye's path, [{ x, y }] in screen fractions (0–1)" }), size: P("num", { about: "target: the bullseye's radius (a fraction of the screen's height)" }),
    speed: P("num", { about: "target: screen fractions a second · needle: swings a second" }), hits: P("int", { about: "target: hits for success" }), at: P("num", { about: "needle: where the sweet spot sits (0–1)" }),
    retry: P("int", { def: 0, about: "how many more tries after a miss (0: fail forward, the default, decision O38)" }),
    retryOn: P("enum", { values: ["fail", "notSuccess"], def: "fail", about: "retry after a fail only, or after an almost too" }),
    retryFrom: P("text", { about: "a step id earlier in the same list to go back to for the retry (else the QTE itself again)" }),
    retryLine: P("text", { def: "Try again!", about: "what the prompt says before a retry" }),
    default: P("enum", { values: QTE_RESULTS, def: "success", about: "the arm a skip (or Esc on the prompt) takes (decision O35)" }),
    arms: P("arms", { about: "what happens after each result: { success: [steps], partial: [steps], fail: [steps] }; a missing arm does nothing and the scene goes on" }),
  }, "A quick-time event: a prompt in Pip's look (the carved wooden key with the player's own button, the quilt-stitch ring counting down) and a little task: press, mash, hold, timed taps, directions, a target or the needle. Each result (success, almost, fail) runs its own arm of steps, then the scene goes on. Fail forward: a miss leads somewhere funny, never a game over; retries only when the author sets them. Keys by action name (remapped keys and controllers work); Relaxed and Auto in the player's settings; a skip takes the default arm.",
  { check: (s, c, p, ctx) => {
    const K = QTE[s.kind]; if (!K) return;
    for (const k of QTE_ARGS) if (s[k] != null && !(k in K.args) && !(k === "action" && s.kind === "sequence") && !(k === "partial" && ["sequence", "direction"].includes(s.kind))) c.warn(p + "." + k, `isn't read by a ${s.kind} QTE`);
    if (s.kind === "mash" && s.goal != null && s.partial != null && s.partial >= s.goal) c.err(p + ".partial", "should be less than the goal");
    if (s.kind === "hold" && s.zone != null && !(Array.isArray(s.zone) && s.zone.length === 2 && s.zone.every(Number.isFinite) && s.zone[0] < s.zone[1])) c.err(p + ".zone", "should be [from, to] seconds held (from < to)");
    if (s.kind === "hold" && s.partial != null && !(s.partial > 0 && s.partial < 1)) c.err(p + ".partial", "should be a share between 0 and 1");
    if (s.kind === "needle" && s.zone != null && !(typeof s.zone === "number" && s.zone > 0 && s.zone < 1)) c.err(p + ".zone", "should be the sweet spot's width, between 0 and 1");
    if (s.kind === "sequence" && s.beats != null) { if (!Array.isArray(s.beats) || !s.beats.length || s.beats.length > 16) c.err(p + ".beats", "should be a list of 1–16 beats"); else s.beats.forEach((b, i) => { const a = typeof b === "string" ? b : b?.action; if (![...QTE_ACTIONS, ...QTE_DIRS].includes(a)) c.err(`${p}.beats[${i}]`, "should be an action name (" + QTE_ACTIONS.join(", ") + ")"); if (typeof b === "object" && b && !(Number.isFinite(b.at) && b.at >= 0)) c.err(`${p}.beats[${i}].at`, "should be seconds"); }); }
    if (s.kind === "direction" && s.dirs != null) { if (!Array.isArray(s.dirs) || !s.dirs.length || s.dirs.length > 8) c.err(p + ".dirs", "should be a list of 1–8 directions"); else s.dirs.forEach((d, i) => { if (!QTE_DIRS.includes(d)) c.err(`${p}.dirs[${i}]`, "should be up, down, left or right"); }); }
    if (s.kind === "target" && s.path != null) { if (!Array.isArray(s.path) || !s.path.length) c.err(p + ".path", "should be a list of points"); else s.path.forEach((q, i) => { if (!(q && Number.isFinite(q.x) && Number.isFinite(q.y) && q.x >= 0 && q.x <= 1 && q.y >= 0 && q.y <= 1)) c.err(`${p}.path[${i}]`, "should be { x, y } in screen fractions (0–1)"); }); }
    if (s.window != null && s.window > 30) c.err(p + ".window", "is over 30 s");
    if (s.retry != null && (s.retry < 0 || s.retry > 5)) c.err(p + ".retry", "should be 0–5");
    if (s.default != null && !K.results.includes(s.default)) c.err(p + ".default", "isn't a result this kind gives");
    if (s.retryFrom != null) (ctx.retryFrom ??= []).push({ id: s.retryFrom, p: p + ".retryFrom" });
  } });

  // a scene's rules (§21.2) with their defaults
  const RULES = {
    skip: { def: "toEnd", values: ["toEnd", "never"], about: "Esc, Enter or Space skips; what comes after still happens (decision O35)" },
    onReload: { def: "skip", values: ["skip", "replay", "checkpoint"], about: "a reload in the middle: apply the end (skip), play it again next time (replay), or resume at the last checkpoint (decision O36)" },
    input: { def: "locked", values: ["locked", "free"], about: "Pip's controls during the scene (decision O34)" },
    letterbox: { def: true, about: "the bars come in at the start and go at the end" },
    world: { def: "hush", values: ["hush", "keep"], about: "the farm's own sounds fade out while the scene plays" },
    music: { def: "duck", values: ["duck", "keep"], about: "the farm's music" },
    replay: { def: false, about: "listed in Esc → Cutscenes (decision O37)" },
    interruptible: { def: false, about: "a higher-priority scene may cut in (this one is skipped to its end)" },
    prio: { def: 2, values: [1, 2, 3], about: "1 everyday, 2 important, 3 story" },
  };
  const TRIGGERS = {
    enterRoom: { about: "Pip walks into a room of the house", params: ["room", "floor"] },
    area: { about: "Pip walks into an area (a rectangle in the yard or on a floor)", params: ["x0", "y0", "x1", "y1", "floor"] },
    interact: { about: "Pip uses an object or talks to someone (E)", params: ["obj", "npc", "label"] },
    flag: { about: "a flag is set (or, with value, has that value)", params: ["flag", "value"] },
    time: { about: "a time of day (phase) or an hour", params: ["phase", "hour"] },
    beat: { about: "an episode beat is reached", params: ["beat"] },
    item: { about: "an item comes into Pip's satchel", params: ["item"] },
    sceneEnd: { about: "another scene ends (or ends with a named outcome)", params: ["scene", "outcome"] },
    legacyEnd: { about: "a hand-made scene ends", params: ["scene"] },
    code: { about: "the hand-made code starts it (shown for reference: the scene player never fires it)", params: ["when"] },
  };
  const LEGACY = ["bedroomStorm", "letter", "sword", "morning", "treasure"];

  // ---------------------------------------------------------------------------------------------- checks
  const isObj = (v) => v != null && typeof v === "object" && !Array.isArray(v);
  const ID_RE = /^[a-z][a-z0-9_]{1,62}$/, STEP_ID = /^[A-Za-z][\w-]{0,40}$/;
  function checker() { const out = []; return { out, err: (path, msg) => out.push({ level: "error", path, msg }), warn: (path, msg) => out.push({ level: "warn", path, msg }) }; }
  const FAMILY = new Set(["mom", "grandpip", "biscuit", "patches", "soot", "pip"]);
  function checkTarget(t, c, p) {
    if (!isObj(t)) return c.err(p, "should be a target object");
    const keys = ["spot", "obj", "actor", "mark", "piece", "prop"].filter((k) => t[k] != null);
    if (keys.length > 1) c.err(p, "names more than one kind of place (" + keys.join(", ") + ")");
    if (!keys.length && !(Number.isFinite(t.x) && Number.isFinite(t.y))) c.err(p, "needs a spot, an obj, an actor, a mark or x and y");
    if (t.offset != null && !(Array.isArray(t.offset) && t.offset.length === 2 && t.offset.every(Number.isFinite))) c.err(p + ".offset", "should be [dx, dy]");
    if (t.prop != null && t.prop !== "basket") c.err(p + ".prop", "only the basket is a place");
    if (t.floor != null && !["ground", "upper", "cellar", "yard", 0, 1, 2].includes(t.floor)) c.err(p + ".floor", "is ground, upper, cellar or yard");
  }
  function checkCond(q, c, p) {
    if (!isObj(q)) return c.err(p, "should be a condition object");
    const known = ["flag", "not", "value", "item", "style", "chance", "phase", "all", "any", "inside", "seen", "qte", "result", "doing"];
    for (const k of Object.keys(q)) if (!known.includes(k)) c.warn(p + "." + k, "isn't a condition this player reads");
    for (const k of ["all", "any"]) if (q[k] != null) { if (!Array.isArray(q[k])) c.err(p + "." + k, "should be a list"); else q[k].forEach((x, i) => checkCond(x, c, `${p}.${k}[${i}]`)); }
    if (q.qte != null && !QTE_RESULTS.includes(q.result ?? "success")) c.err(p + ".result", "should be success, partial or fail");
    if (q.doing != null && !(isObj(q.doing) && typeof q.doing.who === "string" && typeof q.doing.act === "string")) c.err(p + ".doing", "should be { who, act, seated? } (someone doing an act)");
  }
  function checkParam(def, v, c, p, ctx) {
    switch (def.type) {
      case "roles": if (!isObj(v)) return c.err(p, "should be { role: who }"); for (const [r, w] of Object.entries(v)) if (typeof w !== "string" || !(ctx.roles.has(w) || FAMILY.has(w) || /^stand-in:(child|adult|elder)$/.test(w) || /^ch_[a-z0-9_]+$/.test(w))) c.err(`${p}.${r}`, `"${w}" isn't in the cast`); return;
      case "who": if (typeof v !== "string") return c.err(p, "should be an actor's role"); if (!ctx.roles.has(v) && !FAMILY.has(v)) c.err(p, `"${v}" isn't in the cast`); return;
      case "whos": { const L = v === "all" ? [] : Array.isArray(v) ? v : [v]; for (const w of L) if (typeof w !== "string" || (!ctx.roles.has(w) && !FAMILY.has(w))) c.err(p, `"${w}" isn't in the cast`); return; }
      case "target": return checkTarget(v, c, p);
      case "seconds": case "num": if (typeof v !== "number" || !Number.isFinite(v)) return c.err(p, "should be a number"); if (def.type === "seconds" && (v < 0 || v > 600)) c.err(p, "should be 0–600 s"); return;
      case "int": if (!Number.isInteger(v)) c.err(p, "should be a whole number"); return;
      case "bool": if (typeof v !== "boolean") c.err(p, "should be true or false"); return;
      case "text": case "item": case "flag": case "scene": if (typeof v !== "string" || !v) c.err(p, "should be text"); return;
      case "legacy": if (typeof v !== "string" || !(LEGACY.includes(v) || /^moment:\w+$/.test(v))) c.err(p, "should be " + LEGACY.join(", ") + " or moment:<id>"); return;
      case "enum": if (!def.values.includes(v)) c.err(p, "should be one of " + def.values.join(", ")); return;
      case "dir": if (!DIRS.includes(v)) c.err(p, "should be a direction (" + DIRS.join(" ") + ")"); return;
      case "color": if (typeof v !== "string" || !/^#[0-9a-fA-F]{6}$/.test(v)) c.err(p, "should be #rrggbb"); return;
      case "cond": return checkCond(v, c, p);
      case "steps": if (!Array.isArray(v)) return c.err(p, "should be a list of steps"); v.forEach((x, i) => checkStep(x, c, `${p}[${i}]`, ctx)); return;
      case "lines": if (!Array.isArray(v) || !v.length) return c.err(p, "should be a list of lines"); v.forEach((l, i) => { if (!isObj(l) || typeof l.text !== "string") c.err(`${p}[${i}]`, "needs who and text"); else checkParam({ type: "who" }, l.who, c, `${p}[${i}].who`, ctx); }); return;
      case "arms": if (!isObj(v)) return c.err(p, "should be { success: [steps], partial: [steps], fail: [steps] }"); for (const [k, L] of Object.entries(v)) { if (!QTE_RESULTS.includes(k)) c.err(p + "." + k, "isn't a result (success, partial, fail)"); else checkParam({ type: "steps" }, L, c, `${p}.${k}`, ctx); } return;
      case "choices": if (!Array.isArray(v)) return c.err(p, "should be a list of answers"); v.forEach((a, i) => { if (!isObj(a) || typeof a.text !== "string") c.err(`${p}[${i}]`, "needs its text"); else if (a.steps != null) checkParam({ type: "steps" }, a.steps, c, `${p}[${i}].steps`, ctx); }); return;
      default: return;   // any
    }
  }
  function checkStep(s, c, p, ctx) {
    if (!isObj(s)) return c.err(p, "should be a step object");
    ctx.count++;
    const def = S[s.do];
    if (!def) return c.err(p + ".do", s.do == null ? "is missing (what the step does)" : `"${s.do}" isn't a step kind`);
    if (s.id != null) { if (typeof s.id !== "string" || !STEP_ID.test(s.id)) c.err(p + ".id", "should be a short name (letters, digits, - and _)"); else if (ctx.ids.has(s.id)) c.err(p + ".id", `"${s.id}" is used twice`); else ctx.ids.add(s.id); }
    if (s.after != null && !(typeof s.after === "number" && s.after >= 0)) c.err(p + ".after", "should be seconds (0 or more)");
    if (s.wait != null && s.wait !== false && s.wait !== true) c.err(p + ".wait", "should be true or false (false: don't wait for it)");
    for (const [k, d] of Object.entries(def.params)) {
      const v = s[k];
      if (v == null) { if (d.req) c.err(p + "." + k, "is missing"); continue; }
      checkParam(d, v, c, p + "." + k, ctx);
    }
    for (const k of Object.keys(s)) if (!["do", "id", "after", "wait", "note", "need", "lock"].includes(k) && !def.params[k]) c.warn(p + "." + k, `isn't an argument of "${s.do}"`);
    // (creator C25: need = the id of an animation request in the scene's needs list, the step plays a placeholder act
    // until it's made; lock = the AI never changes this step)
    if (s.need != null && (typeof s.need !== "string" || !s.need)) c.err(p + ".need", "should be the id of an entry in the needs list");
    if (s.need != null && ctx.needs && !ctx.needs.has(s.need)) c.warn(p + ".need", `"${s.need}" isn't in the scene's needs list`);
    if (s.lock != null && typeof s.lock !== "boolean") c.err(p + ".lock", "should be true or false");
    if (s.do === "branch" && s.arms) c.warn(p + ".arms", "a branch uses then / else");
    if (s.do === "call" && s.scene === ctx.id) c.err(p + ".scene", "a scene can't call itself");
    def.check?.(s, c, p, ctx);
  }
  function validate(doc) {
    const c = checker();
    if (!isObj(doc)) { c.err("", "isn't an object"); return c.out; }
    if (doc.format !== FORMAT) c.err("format", `should be "${FORMAT}"`);
    if (!Number.isInteger(doc.v) || doc.v < 1) c.err("v", "should be 1"); else if (doc.v > VERSION) c.warn("v", "is newer than this player reads");
    if (typeof doc.id !== "string" || !ID_RE.test(doc.id)) c.err("id", "should be lower case letters, digits and _ (starting with a letter)");
    if (typeof doc.name !== "string" || !doc.name) c.err("name", "is missing");
    const roles = new Set();
    if (!Array.isArray(doc.cast)) c.err("cast", "should be a list");
    else { if (doc.cast.length > LIMITS.actors) c.err("cast", `has more than ${LIMITS.actors} actors`); doc.cast.forEach((a, i) => { if (!isObj(a) || typeof a.role !== "string" || typeof a.who !== "string") return c.err(`cast[${i}]`, "needs role and who"); if (roles.has(a.role)) c.err(`cast[${i}].role`, "is used twice"); roles.add(a.role); if (!FAMILY.has(a.who) && !/^stand-in:\w+$/.test(a.who) && !(doc.quick && /^\$(self|target|pip)$/.test(a.who))) c.warn(`cast[${i}].who`, `"${a.who}" isn't a family member (the cast runtime, C11, adds more)`); }); }
    for (const [i, m] of (doc.marks ?? []).entries()) if (!isObj(m) || typeof m.id !== "string" || !Number.isFinite(m.x) || !Number.isFinite(m.y)) c.err(`marks[${i}]`, "needs id, x and y");
    const marks = new Set((doc.marks ?? []).map((m) => m?.id));
    const rules = doc.rules ?? {};
    if (!isObj(rules)) c.err("rules", "should be an object");
    else for (const [k, v] of Object.entries(rules)) { const d = RULES[k]; if (!d) { c.warn("rules." + k, "isn't a rule"); continue; } if (d.values && !d.values.includes(v)) c.err("rules." + k, "should be one of " + d.values.join(", ")); }
    for (const [i, t] of (doc.triggers ?? []).entries()) {
      if (!isObj(t) || !TRIGGERS[t.on]) { c.err(`triggers[${i}].on`, "should be one of " + Object.keys(TRIGGERS).join(", ")); continue; }
      if (t.repeat != null && !["once", "daily", "always"].includes(t.repeat)) c.err(`triggers[${i}].repeat`, "should be once, daily or always");
      if (t.if != null) checkCond(t.if, c, `triggers[${i}].if`);
    }
    if (!Array.isArray(doc.steps)) c.err("steps", "should be a list");
    else {
      const ctx = { roles, marks, ids: new Set(), count: 0, id: doc.id, needs: Array.isArray(doc.needs) ? new Set(doc.needs.map((n) => n?.id).filter(Boolean)) : null };
      doc.steps.forEach((s, i) => checkStep(s, c, `steps[${i}]`, ctx));
      if (!doc.steps.length) c.err("steps", "needs at least one step");
      if (ctx.count > LIMITS.steps) c.err("steps", `has ${ctx.count} steps (at most ${LIMITS.steps})`);
      else if (ctx.count > LIMITS.warnSteps) c.warn("steps", `has ${ctx.count} steps (over ${LIMITS.warnSteps}: split it?)`);
      // (a QTE's retryFrom must name a step of the scene)
      for (const r of ctx.retryFrom ?? []) if (!ctx.ids.has(r.id)) c.err(r.p, `"${r.id}" isn't a step of this scene`);
      // (marks named by targets must exist)
      walk(doc.steps, (s, p) => { for (const k of ["to", "at", "target"]) if (isObj(s[k]) && s[k].mark != null && !marks.has(s[k].mark)) c.err(`${p}.${k}.mark`, `"${s[k].mark}" isn't one of the scene's marks`); }, "steps");
    }
    if (doc.outcomes != null && !isObj(doc.outcomes)) c.err("outcomes", "should be an object (outcome name → { flags, give })");
    return c.out;
  }
  // every step, depth first, with its path (children of together / loop / branch / choice)
  function walk(steps, fn, path = "steps") {
    (steps ?? []).forEach((s, i) => {
      const p = `${path}[${i}]`; if (!isObj(s)) return; fn(s, p);
      if (Array.isArray(s.steps)) walk(s.steps, fn, p + ".steps");
      if (Array.isArray(s.then)) walk(s.then, fn, p + ".then");
      if (Array.isArray(s.else)) walk(s.else, fn, p + ".else");
      if (Array.isArray(s.choices)) s.choices.forEach((a, j) => walk(a?.steps, fn, `${p}.choices[${j}].steps`));
      if (isObj(s.arms)) for (const r of QTE_RESULTS) if (Array.isArray(s.arms[r])) walk(s.arms[r], fn, `${p}.arms.${r}`);
    });
  }
  // defaults filled in (a new object; the document wins)
  function normalise(doc) {
    const d = JSON.parse(JSON.stringify(doc ?? {}));
    d.format = FORMAT; d.v = d.v ?? VERSION;
    for (const k of ["cast", "marks", "props", "triggers", "steps", "needs", "ai", "versions"]) if (!Array.isArray(d[k])) d[k] = [];
    d.rules = { ...Object.fromEntries(Object.entries(RULES).map(([k, r]) => [k, r.def])), ...(isObj(d.rules) ? d.rules : {}) };
    if (!isObj(d.outcomes)) d.outcomes = { end: { flags: {}, give: [] } };
    return d;
  }
  // the plain sentence for a step ("Mom walks to the hearth")
  function placeText(t) { if (!isObj(t)) return String(t ?? "?"); if (t.spot) return "the " + t.spot; if (t.obj) return "the " + t.obj; if (t.actor) return t.actor; if (t.mark) return "mark " + t.mark; return `(${t.x}, ${t.y}${t.floor != null ? ", " + t.floor : ""})`; }
  function sentence(s) {
    const def = S[s?.do]; if (!def) return "(?)";
    return def.sentence.replace(/\{(\w+)\}/g, (_, k) => {
      if (k === "n") return String((s.lines ?? s.choices ?? []).length);
      if (k === "kind" && s.do === "qte") return QTE[s.kind]?.label.toLowerCase() ?? String(s.kind);
      const v = s[k] ?? def.params[k]?.def;
      if (v == null) return k === "to" ? "" : "…";
      if (isObj(v)) return k === "if" ? JSON.stringify(v) : placeText(v);
      if (Array.isArray(v)) return v.join(" and ");
      if (k === "on") return v ? "on" : "off";
      return String(v);
    }).replace(/\s+$/, "");
  }
  return { FORMAT, VERSION, DIRS, LIMITS, FAMILIES, TYPES, STEPS: S, RULES, TRIGGERS, LEGACY, QTE, QTE_ACTIONS, QTE_DIRS, QTE_RESULTS, QTE_DIFFICULTY, QTE_MODES, QTE_OPTIONS, validate, normalise, sentence, walk, placeText };
});
