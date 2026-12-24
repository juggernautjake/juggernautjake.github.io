// Bug notes from the game (creator PLAN §40.5, phase C77.2): in dev mode (the console's "dev on"), F8 opens "Note a
// bug". It keeps, from the moment F8 was pressed: a picture of the screen, where Pip is (inside or out, the floor, x and
// y, the time, the weather, the style), the build, a save of the whole game and the console's last lines; you add what
// happened, how bad it is and (if you like) the steps. On the creator's dev server the note goes to assets/bugs/ (the
// Bugs room: Production → Quality → Bugs); anywhere else it's kept in this browser and can be copied.
// index.html?bug=<id> goes back to a note's spot: its save is loaded (as test saves are) and the note's words are shown.
//   game.bugs = Village.Bugs.install(game, { canvas, stage }) → { open(), close(), isOpen, capture(), send(note),
//     local() (the notes kept in this browser), TEXT }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const LOCAL = "pip-bugs-local", LOCAL_MAX = 20, API = "/api/creator/bugs";
  const TEXT = {
    title: "Note a bug", what: "What happened?", whatHint: "Say it in a few words: “Mom walks through the table”",
    how: "How bad is it?", steps: "How to make it happen (if you know)", stepsHint: "One step a line",
    keeps: "It keeps a picture of the screen, where Pip is, the time and a save, so you can come back to this exact spot.",
    save: "Save the note", cancel: "Cancel", need: "Say what happened first.", sending: "Saving the note…",
    sent: (id) => `Noted (${id}). It's in the creator: Production → Bugs.`,
    kept: "There's no creator server here, so the note is kept in this browser. Copy it to send it on:", copy: "Copy the note", copied: "Copied.",
    back: (name) => `Back at the spot of the bug note “${name}”.`, noBug: (id) => `There's no bug note “${id}”.`,
    devOnly: "F8 notes a bug in dev mode (the console's “dev on”).",
  };
  const SEV = [["small", "A small thing"], ["annoying", "Annoying"], ["serious", "Serious"], ["blocks", "Stops play"]];
  const CSS = `.vbug{position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:45;width:min(94%,420px);background:#0d1116f2;border:2px solid #f2b443;border-radius:10px;box-shadow:0 6px 0 #0008;padding:10px 12px;color:#e8ece9;font:13px/1.4 "Pixelify Sans",ui-sans-serif,system-ui,sans-serif;display:grid;gap:7px}
.vbug[hidden]{display:none}.vbug b{color:#f2b443;font-size:15px}.vbug label{display:grid;gap:3px}.vbug .dim{color:#a9b4ae;font-size:12px}
.vbug input,.vbug textarea{background:#141a1f;border:1px solid #33424e;border-radius:6px;color:#fff;font:inherit;padding:5px 7px}.vbug textarea{resize:vertical;min-height:48px}
.vbug input:focus,.vbug textarea:focus{border-color:#7fc8a9;outline:none}.vbug .sev{display:flex;flex-wrap:wrap;gap:5px}
.vbug .sev button{font:inherit;font-size:12px;padding:3px 9px;border-radius:12px;border:1px solid #33424e;background:#1b252d;color:#e8ece9;cursor:pointer}.vbug .sev button[aria-pressed=true]{background:#7fc8a9;border-color:#7fc8a9;color:#0d1116}
.vbug .row{display:flex;gap:8px;justify-content:flex-end;align-items:center}.vbug .row .msg{flex:1}.vbug button.go{font:inherit;padding:5px 12px;border-radius:7px;border:1px solid #f2b443;background:#f2b443;color:#1a1408;cursor:pointer}
.vbug button.no{font:inherit;padding:5px 12px;border-radius:7px;border:1px solid #33424e;background:#1b252d;color:#e8ece9;cursor:pointer}.vbug img{width:100%;border-radius:6px;image-rendering:pixelated;max-height:120px;object-fit:contain;background:#000}
.vbug-banner{position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:44;max-width:92%;background:#0d1116e8;border:1px solid #f2b443;border-radius:8px;color:#ffe9b8;font:12px/1.35 "Pixelify Sans",ui-sans-serif,system-ui,sans-serif;padding:5px 10px;pointer-events:none}`;
  const pad = (n) => String(n).padStart(2, "0");
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function install(game, { canvas = null, stage = null } = {}) {
    const doc = root.document;
    const B = { isOpen: false, TEXT, snap: null };
    const host = () => stage ?? doc?.getElementById("stage") ?? doc?.body;
    const devOn = () => Boolean(game.dev?.on);
    // ---- what the moment holds
    function timeWords() { try { const C = game.vil?.clock, h = C?.hourShown?.(); if (typeof h !== "number") return null; const H = Math.floor(h) % 24, M = Math.floor((h - Math.floor(h)) * 60); return `${((H + 11) % 12) + 1}:${pad(M)} ${H < 12 ? "am" : "pm"}`; } catch { return null; } }
    function where() {
      const pc = game.pc ?? {}, H = game.house, inside = Boolean(pc.inside), F = inside && H?.FLOORS ? H.FLOORS[H.floor] : null;
      const ep = (() => { try { return game.episodes?.state?.()?.id ?? null; } catch { return null; } })();
      return { zone: "farm", building: inside ? (H?.id ?? "the farmhouse") : null, floor: F?.name ?? null, x: Math.round(pc.x ?? 0), y: Math.round(pc.y ?? 0), time: timeWords(), weather: game.vil?.weather?.st?.label ?? null, style: game.style ?? null, episode: ep };
    }
    function shot() {
      try { const src = canvas ?? stage?.querySelector?.("canvas"); if (!src?.width) return null; const k = Math.min(1, 640 / src.width), c = doc.createElement("canvas"); c.width = Math.round(src.width * k); c.height = Math.round(src.height * k); const g = c.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(src, 0, 0, c.width, c.height); return c.toDataURL("image/jpeg", 0.85); } catch { return null; }
    }
    B.capture = () => {
      let save = null; try { save = V.Save?.envelope ? V.Save.envelope("bug", { game, thumb: null }) : null; if (save) { save.slot = null; save.name = "A bug note's save"; } } catch { save = null; }
      return { where: where(), build: { game: V.Save?.GAME ?? null, data: V.BUNDLE_HASH ?? null }, save, shot: shot(), log: V.Crash?.log?.() ?? [] };
    };
    // ---- the form
    let el = null, sev = "annoying";
    function build() {
      if (!doc.getElementById("vbug-css")) { const s = doc.createElement("style"); s.id = "vbug-css"; s.textContent = CSS; doc.head.appendChild(s); }
      el = doc.createElement("div"); el.className = "vbug"; el.hidden = true; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", TEXT.title);
      el.innerHTML = `<b>${TEXT.title}</b><img alt="The screen when F8 was pressed" hidden><label><span>${TEXT.what}</span><input type="text" class="vbug-what" maxlength="120" placeholder="${esc(TEXT.whatHint)}"></label>
<div><span>${TEXT.how}</span><div class="sev" role="group" aria-label="${TEXT.how}">${SEV.map(([k, l]) => `<button type="button" data-sev="${k}" aria-pressed="false">${l}</button>`).join("")}</div></div>
<label><span>${TEXT.steps}</span><textarea class="vbug-steps" rows="2" placeholder="${esc(TEXT.stepsHint)}"></textarea></label><p class="dim">${TEXT.keeps}</p>
<div class="row"><span class="msg dim" role="status" aria-live="polite"></span><button type="button" class="no">${TEXT.cancel}</button><button type="button" class="go">${TEXT.save}</button></div>`;
      el.querySelectorAll(".sev button").forEach((b) => { b.onclick = () => setSev(b.dataset.sev); });
      el.querySelector(".no").onclick = () => B.close();
      el.querySelector(".go").onclick = () => submit();
      // (every key here stays here: the game never sees typing; Esc closes, Enter in the first box saves)
      for (const t of ["keydown", "keyup", "keypress"]) el.addEventListener(t, (e) => { e.stopPropagation(); if (t !== "keydown") return; if (e.key === "Escape") { e.preventDefault(); B.close(); } else if (e.key === "Enter" && e.target.classList.contains("vbug-what")) { e.preventDefault(); submit(); } });
      host().appendChild(el);
    }
    function setSev(k) { sev = k; el.querySelectorAll(".sev button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.sev === k))); }
    const msg = (t) => { const m = el?.querySelector(".msg"); if (m) m.textContent = t; };
    B.open = () => {
      if (!doc) return false;
      B.snap = B.capture();
      if (!el) build();
      el.querySelector(".vbug-what").value = ""; el.querySelector(".vbug-steps").value = ""; setSev("annoying"); msg("");
      el.querySelector(".copybox")?.remove();
      const img = el.querySelector("img"); if (B.snap.shot) { img.src = B.snap.shot; img.hidden = false; } else img.hidden = true;
      el.hidden = false; B.isOpen = true; game.input?.clear?.(); game.bugOpen = true;
      setTimeout(() => el.querySelector(".vbug-what")?.focus({ preventScroll: true }), 0);
      return true;
    };
    B.close = () => { if (!el) return; el.hidden = true; B.isOpen = false; game.bugOpen = false; game.input?.clear?.(); try { (canvas ?? stage)?.focus?.({ preventScroll: true }); } catch { /* */ } };
    B.local = () => { try { const v = JSON.parse(root.localStorage?.getItem(LOCAL) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
    B.send = async (note) => {
      try { const r = await fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(note) }); const j = await r.json().catch(() => null); if (r.ok && j?.ok) return { ok: true, id: j.id }; if (j?.why) return { ok: false, why: j.why }; } catch { /* no dev server */ }
      try { const list = B.local(); list.push({ ...note, kept: new Date().toISOString() }); root.localStorage?.setItem(LOCAL, JSON.stringify(list.slice(-LOCAL_MAX))); } catch { /* full */ }
      return { ok: false, local: true };
    };
    async function submit() {
      const what = el.querySelector(".vbug-what").value.trim(); if (!what) { msg(TEXT.need); el.querySelector(".vbug-what").focus(); return; }
      msg(TEXT.sending);
      const note = { name: what, steps: el.querySelector(".vbug-steps").value, severity: sev, source: "game", ...B.snap };
      const r = await B.send(note);
      if (r.ok) { msg(TEXT.sent(r.id)); B.last = r.id; setTimeout(() => { if (B.isOpen) B.close(); }, 1600); return; }
      if (r.why) { msg(r.why); return; }
      msg(TEXT.kept);
      const box = doc.createElement("div"); box.className = "row copybox"; box.innerHTML = `<button type="button" class="no">${TEXT.copy}</button>`;
      box.firstChild.onclick = () => { const t = JSON.stringify({ format: "pip-bug-draft", ...note }); (root.navigator?.clipboard?.writeText?.(t) ?? Promise.reject()).then(() => msg(TEXT.copied), () => msg("Couldn't copy here.")); };
      el.querySelector(".row").before(box);
    }
    // F8: before the game's own keys (the console's own capture listener comes first and leaves F8 alone)
    if (root.addEventListener) root.addEventListener("keydown", (e) => {
      if (e.code !== "F8" || e.repeat) return;
      if (!devOn()) return;
      e.preventDefault(); e.stopPropagation();
      if (B.isOpen) B.close(); else B.open();
    }, true);
    // ---- index.html?bug=<id>: back to the note's spot (its save, loaded as a test save is), then its words
    try {
      const id = new URLSearchParams(root.location?.search ?? "").get("bug"), K = "pip-bug-started:" + id;
      if (id && /^bug_[a-z0-9_]{4,60}$/.test(id)) {
        // (the dev server's route first: it reads where the notes are kept; then the file itself)
        const get = (u) => fetch(u, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        get(`${API}/${id}`).then((n) => n?.format === "pip-bug" ? n : get(`assets/bugs/${id}.json`)).then((n) => {
          if (!n) { console.warn(TEXT.noBug(id)); return; }
          const first = !root.sessionStorage?.getItem(K);
          if (first && n.save && game.saves?.load) { root.sessionStorage?.setItem(K, "1"); game.saves.load("test", { env: n.save }); return; }
          B.note = n; const b = doc.createElement("div"); b.className = "vbug-banner"; b.setAttribute("role", "status"); b.textContent = TEXT.back(n.name);
          if (!doc.getElementById("vbug-css")) { const s = doc.createElement("style"); s.id = "vbug-css"; s.textContent = CSS; doc.head.appendChild(s); }
          host().appendChild(b); setTimeout(() => b.remove(), 9000);
        }).catch(() => {});
      }
    } catch { /* */ }
    return B;
  }
  V.Bugs = { install, TEXT, LOCAL };
})(typeof window !== "undefined" ? window : globalThis);
