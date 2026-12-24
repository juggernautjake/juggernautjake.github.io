// Draws rig frames off the main thread (the 3D style's characters): the game never waits for a new pose.
// In: { key, pose, dir, outfit } · Out: { key, w, h, px (ArrayBuffer, transferred), ax, ay, anchors }
// A pose that can't be drawn answers { key, error } (the game keeps the last frame and logs it once); a script that
// can't load, or an error outside a job, answers { fatal } so the game stops using this worker (render3d.js, cutscene.js
// draw on the main thread instead) and the crash records hear of it (creator C77: the catcher covers the workers too).
self.window = self;
self.onerror = (msg, file, line) => { try { self.postMessage({ fatal: String(msg) + (file ? " (" + String(file).split("/").pop() + ":" + line + ")" : "") }); } catch { /* */ } return true; };
try { importScripts("../engine/rig.js", "../engine/anims.js", "../engine/pip-village-anims.js", "../shared/knit-colors.js", "../shared/basket-knits.js", "family-rig.js", "basket-rig.js", "held-rig.js", "home-rig.js", "face-kit.js", "hair-kit.js", "humanoid-rig.js", "humanoid-paint.js", "cast-rig.js", "../shared/village-gear-data.js", "../shared/village-gear.js"); } catch (e) { self.postMessage({ fatal: "rig worker: a script didn't load: " + String(e?.message ?? e) }); }   // (the gear kit: worn gear from data on Pip and the cast, creator C12)
self.onmessage = (e) => {
  const jobs = Array.isArray(e.data) ? e.data : [e.data];
  for (const { key, pose, dir, outfit } of jobs) {
    if (!self.Pip?.Rig?.render) { self.postMessage({ key, error: "rig worker: the rig didn't load" }); continue; }
    try {
      const fr = self.Pip.Rig.render(pose, { dir, outfit: outfit ?? "peasant" });
      const px = fr.px.slice();
      self.postMessage({ key, w: fr.w, h: fr.h, px: px.buffer, ax: fr.ax, ay: fr.ay, anchors: fr.anchors }, [px.buffer]);
    } catch (err) { self.postMessage({ key, error: String(err?.stack ?? err).slice(0, 600) }); }
  }
};
