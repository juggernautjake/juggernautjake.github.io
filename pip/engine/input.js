// Pip's controls: keyboard (+ mouse), mouse only, and a controller, turned into one "intent" each frame.
// The bindings are plain data (Pip.Input.DEFAULTS), ready to be made rebindable in Settings later: copy, change, pass in.
//   const inp = Pip.Input.create({ el, bindings, toWorld(clientX, clientY) → { x, y }, active: () => bool })
//   inp.poll(now, pip) → { mx, my, run, jump, attack, attackAim, interact, dash, emote, close, mute, device, any }
//   inp.device  "keyboard" | "mouse" | "gamepad" (the one used last: the prompts show its buttons)
//   inp.glyph(action) → the button to show for an action on the device in use ("J", "Click", "X"…)
//   inp.press(action) / inp.hold(action, on) / inp.setMove(x, y)   (for tests and the on-screen buttons)
// Walking is a tap or hold; a double-tap (two presses within doubleTapMs) and hold runs; Shift runs too.
(function (root) {
  "use strict";
  const Pip = root.Pip = root.Pip || {};
  const DEFAULTS = {
    doubleTapMs: 280,
    keyboard: {
      up: ["KeyW", "ArrowUp"], down: ["KeyS", "ArrowDown"], left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"],
      run: ["ShiftLeft", "ShiftRight"], jump: ["Space"], attack: ["KeyJ"], dash: ["KeyK"], interact: ["KeyE"], drop: ["KeyQ"], talk: ["KeyV"],
      emote1: ["Digit1"], emote2: ["Digit2"], emote3: ["Digit3"], emote4: ["Digit4"], emote5: ["Digit5"], emote6: ["Digit6"], emote7: ["Digit7"],
      mute: ["KeyM"], close: ["Escape"],
    },
    // mouse only: left = attack toward the cursor, hold right = walk toward it, double right-click and hold = run,
    // the wheel or middle button = jump (clicking an interaction bubble uses it)
    mouse: { attack: 0, move: 2, jump: 1, wheelJump: true },
    // a standard controller (Xbox layout): stick / d-pad move, full tilt or RB / RT run, A jump, X attack, B interact, Y emote
    gamepad: { jump: 0, interact: 1, attack: 2, emote: 3, run: [5, 7], up: 12, down: 13, left: 14, right: 15, deadzone: 0.22, runTilt: 0.92 },
  };
  const NAMES = { Space: "Space", ShiftLeft: "Shift", ShiftRight: "Shift", Escape: "Esc", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" };
  const keyName = (code) => NAMES[code] ?? code.replace(/^Key|^Digit/, "");
  const PAD = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT"];

  function create({ el, bindings = DEFAULTS, toWorld = null, active = () => true } = {}) {
    const B = bindings, K = B.keyboard;
    const down = new Set(), presses = [], dirTap = {};
    let mouseAtk = false, padAtk = false;   // the attack button held down (drawing a bow)
    let device = "keyboard", tapRun = false, mouseMove = false, mouseRun = false, lastRight = 0, cursor = null, forced = null;
    const held = new Set();
    const actionOf = (code) => Object.keys(K).filter((a) => K[a].includes(code));
    const isOurs = (code) => actionOf(code).length > 0;
    const DIRS = ["up", "down", "left", "right"];
    function onKey(e) {
      if (!active()) return false;
      if (e.ctrlKey || e.metaKey || e.altKey) return false;
      const acts = actionOf(e.code); if (!acts.length) return false;
      device = "keyboard";
      if (e.type === "keydown") {
        if (!down.has(e.code)) {
          for (const a of acts) {
            if (DIRS.includes(a)) {
              const now = performance.now();
              if (now - (dirTap[a] ?? -1e9) < B.doubleTapMs) tapRun = true;
              dirTap[a] = now;
            } else presses.push({ a, t: performance.now() });
          }
        }
        down.add(e.code);
      } else down.delete(e.code);
      if (!DIRS.some((d) => K[d].some((c) => down.has(c)))) tapRun = false;   // every direction let go: back to walking
      return true;
    }
    const pressedKey = (a) => K[a]?.some((c) => down.has(c));
    // ---- the mouse
    function onPointer(e) {
      if (!active()) return;
      if (e.type === "pointerdown") {
        device = "mouse";
        cursor = toWorld?.(e.clientX, e.clientY) ?? null;
        if (e.button === B.mouse.attack) { presses.push({ a: "attack", t: performance.now(), aim: cursor }); mouseAtk = true; }
        else if (e.button === B.mouse.move) { const now = performance.now(); mouseRun = now - lastRight < B.doubleTapMs; lastRight = now; mouseMove = true; }
        else if (e.button === B.mouse.jump) { e.preventDefault(); presses.push({ a: "jump", t: performance.now() }); }
      } else if (e.type === "pointermove") { if (mouseMove || device === "mouse") cursor = toWorld?.(e.clientX, e.clientY) ?? cursor; }
      else if (e.type === "pointerup") { if (e.button === B.mouse.move) { mouseMove = false; mouseRun = false; } if (e.button === B.mouse.attack) mouseAtk = false; }
    }
    function onWheel(e) { if (!active() || !B.mouse.wheelJump) return; e.preventDefault(); if (Math.abs(e.deltaY) > 2) { device = "mouse"; presses.push({ a: "jump", t: performance.now() }); } }
    if (el) {
      el.addEventListener("pointerdown", onPointer); addEventListener("pointermove", onPointer); addEventListener("pointerup", onPointer);
      el.addEventListener("wheel", onWheel, { passive: false });
      el.addEventListener("contextmenu", (e) => e.preventDefault());
    }
    // ---- the controller
    const padPrev = [];
    let padRun = false, padAx = 0, padAy = 0;
    function pollPad() {
      const gp = [...(root.navigator?.getGamepads?.() ?? [])].find(Boolean); if (!gp) { padAx = padAy = 0; return; }
      const G = B.gamepad, b = (i) => Boolean(gp.buttons[i]?.pressed), edge = (i) => b(i) && !padPrev[i];
      let ax = gp.axes[0] ?? 0, ay = gp.axes[1] ?? 0; const mag = Math.hypot(ax, ay);
      if (mag < G.deadzone) { ax = 0; ay = 0; }
      if (b(G.left)) ax = -1; if (b(G.right)) ax = 1; if (b(G.up)) ay = -1; if (b(G.down)) ay = 1;
      padAx = ax; padAy = ay; padRun = G.run.some(b) || mag > G.runTilt; padAtk = b(G.attack);
      const t = performance.now();
      for (const [a, i] of [["jump", G.jump], ["attack", G.attack], ["interact", G.interact], ["emote", G.emote]]) if (edge(i)) presses.push({ a, t });
      if (ax || ay || gp.buttons.some((x) => x.pressed)) device = "gamepad";
      gp.buttons.forEach((x, i) => (padPrev[i] = x.pressed));
    }
    function take(a, win = 180, now = performance.now()) {
      const i = presses.findIndex((p) => p.a === a && now - p.t < win);
      if (i < 0) return null;
      const p = presses[i]; presses.splice(i, 1); return p;
    }
    function poll(now = performance.now(), pip = null) {
      pollPad();
      while (presses.length && now - presses[0].t > 400) presses.shift();
      let mx = 0, my = 0, run = false;
      if (pressedKey("left") || held.has("left")) mx -= 1; if (pressedKey("right") || held.has("right")) mx += 1;
      if (pressedKey("up") || held.has("up")) my -= 1; if (pressedKey("down") || held.has("down")) my += 1;
      run = pressedKey("run") || tapRun || held.has("run");
      if (padAx || padAy) { mx = padAx; my = padAy; run = run || padRun; }
      if (!mx && !my && mouseMove && cursor && pip) {
        const dx = cursor.x - pip.x, dy = cursor.y - pip.y, d = Math.hypot(dx, dy);
        if (d > 4) { mx = dx / d; my = dy / d; run = mouseRun; }
      }
      if (forced) { mx = forced[0]; my = forced[1]; }
      const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; }
      const atk = take("attack");
      const emoteN = [1, 2, 3, 4, 5, 6, 7].find((n) => take("emote" + n));
      const out = {
        mx, my, run, jump: Boolean(take("jump")), attack: Boolean(atk), attackAim: atk?.aim ?? null, interact: Boolean(take("interact")), drop: Boolean(take("drop")), dash: Boolean(take("dash")),
        emote: emoteN ?? (take("emote") ? "next" : null), close: Boolean(take("close")), mute: Boolean(take("mute")), device,
        attackHeld: Boolean(pressedKey("attack") || held.has("attack") || mouseAtk || padAtk), cursor,
        dashHeld: Boolean(pressedKey("dash") || held.has("dash")),   // (K held: a shield held up, creator C12)
      };
      out.any = Boolean(mx || my || out.jump || out.attack || out.interact || out.drop || out.dash || out.emote);
      return out;
    }
    const glyph = (a) => {
      if (device === "gamepad") { const G = B.gamepad; const i = { jump: G.jump, attack: G.attack, interact: G.interact, emote: G.emote }[a]; return i != null ? PAD[i] : a === "run" ? "RB" : a === "move" ? "Stick" : a; }
      if (device === "mouse") return { attack: "Click", jump: B.mouse.wheelJump ? "Wheel" : "Middle-click", move: "Hold right-click", run: "Double right-click", interact: "Click" }[a] ?? (K[a] ? keyName(K[a][0]) : a);
      if (a === "move") return "WASD";
      if (a === "run") return "Double-tap";
      return K[a] ? keyName(K[a][0]) : a;
    };
    return {
      onKey, poll, glyph, isOurs, take,
      get device() { return device; }, set device(d) { device = d; },
      press(a, aim = null) { presses.push({ a, t: performance.now(), aim }); },
      hold(a, on) { if (on) held.add(a); else held.delete(a); },
      setMove(x, y) { forced = x == null ? null : [x, y]; },
      clear() { down.clear(); held.clear(); presses.length = 0; tapRun = false; mouseMove = false; forced = null; mouseAtk = false; },
      bindings: B,
    };
  }
  Pip.Input = { create, DEFAULTS, keyName };
})(typeof window !== "undefined" ? window : globalThis);
