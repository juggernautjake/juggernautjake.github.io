// P5 step 5.4 — the asset definitions of the 131 model assets (tools/map-editor/PLAN.md §6.1, CATALOGUE "The asset
// definition"): per library a data file (art3d/defs/seating.js, big.js, home.js, cellar.js) with each asset's colour regions
// named by hand (what the region paints: "Seat cushion", "Drawer pulls"), and any collision / attach overrides; this file
// derives the rest from the asset's own meta and installs it all as meta.defs:
//   { layer, collide: [{ layer, box: { x0, y0, x1, y1 } (world px from the anchor, rot S) | strip: { w, d, z0, z1 }, h }],
//     attach: { surfaces: [{ z, rect }], seats, places, lie, wall: { back, z0, z1 } | null, hang: { z } | null },
//     occluder: true | false (a suggestion for the editor: tall pieces hide what's behind them), regions: { name: label } }
// and puts the hand-named labels on meta.regions (the editor's colour panel and the asset sheet show them). The game doesn't
// load this file (the editor and the sheets do), so nothing the game draws or does changes.
//   Village.AssetDefs.add(lib, { name: { regions: { region: "Label" }, collide?, attach?, occluder? } })
//   Village.AssetDefs.of(name) → the definition (derived + hand data)      Village.AssetDefs.install() (re-run after a load)
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.AssetDefs) return;
  const I = () => V.Interior;
  const HAND = {}, LIB = {};
  const r2 = (v) => Math.round(v * 100) / 100;
  function layerOf(m) {
    if (m.mount === "wall") return "wall-mount";
    if (m.mount === "table" || m.mount === "overlay") return "small-object";
    if (m.mount === "overhead") return "overhead";
    if (m.mount === "flat" || /^rugs?$/i.test(String(m.cat || ""))) return "floor-decal";
    return "furniture";
  }
  function derive(name) {
    const e = I() && I().sprites["3d"][name]; if (!e) return null;
    const m = e.meta || {}, layer = layerOf(m), hand = HAND[name] || {};
    let s = null; try { s = I().get("3d", name, (m.states || [])[0], "S"); } catch (err) { /* */ }
    const h = s && s.c ? s.c.height : 0, foot = m.foot || (s && s.foot) || null, solid = (s && s.solid) || m.solid || null;
    const out = { lib: LIB[name] || null, layer };
    if (layer === "wall-mount") out.collide = [{ layer, strip: { w: foot ? foot.w : s ? s.c.width : 8, d: foot ? foot.d : 2, z0: m.z || 0, z1: r2((m.z || 0) + h) } }];
    else if (layer === "floor-decal" || layer === "overhead") out.collide = [{ layer, box: foot ? { x0: -foot.w / 2, y0: -foot.d, x1: foot.w / 2, y1: 0 } : null, h: 0 }];
    else out.collide = [{ layer, box: solid || (foot ? { x0: -foot.w / 2, y0: -foot.d, x1: foot.w / 2, y1: 0 } : null), h: Math.max(1, h - (foot ? foot.d : 0)) }];
    const sf = m.surface && m.surface.z != null ? [{ z: m.surface.z, rect: m.surface.S || (foot ? { x0: -foot.w / 2, y0: -foot.d, x1: foot.w / 2, y1: 0 } : null) }] : [];
    out.attach = {
      surfaces: sf, seats: m.seats ? Object.keys(m.seats).length : m.seat ? 1 : 0, places: m.places && m.places.S ? m.places.S.length : 0, lie: Boolean(m.lie),
      wall: m.against === "wall" || layer === "wall-mount" ? { back: foot ? -foot.d : 0, z0: m.z || 0, z1: r2((m.z || 0) + h) } : null,
      hang: layer === "overhead" ? { z: m.z || 0 } : null,
    };
    out.occluder = m.occluder != null ? Boolean(m.occluder) : layer === "furniture" && h - (foot ? foot.d : 0) >= 40;
    for (const k of ["collide", "attach", "occluder"]) if (hand[k] != null) out[k] = typeof hand[k] === "object" && !Array.isArray(hand[k]) && out[k] && typeof out[k] === "object" ? Object.assign({}, out[k], hand[k]) : hand[k];
    out.regions = Object.assign({}, hand.regions || {});
    return out;
  }
  function installOne(name) {
    for (const style of ["3d", "2d"]) {
      const e = I() && I().sprites[style] && I().sprites[style][name]; if (!e || !e.meta) continue;
      const m = e.meta, d = derive(name); if (!d) continue;
      Object.defineProperty(m, "defs", { configurable: true, enumerable: false, value: d });
      // the hand-named labels on the colour regions (the lazy getter wrapped: the regions themselves don't change)
      const desc = Object.getOwnPropertyDescriptor(m, "regions");
      if (desc && desc.get && !desc.get._defs && Object.keys(d.regions).length) {
        const get0 = desc.get, labels = d.regions;
        const get = function () { const R = get0.call(this); if (R && !R._named) { for (const [k, lab] of Object.entries(labels)) if (R[k]) R[k].label = lab + " (" + R[k].from.join(", ") + ")"; Object.defineProperty(R, "_named", { value: true }); } return R; };
        get._defs = true;
        Object.defineProperty(m, "regions", { configurable: true, enumerable: false, get });
      }
    }
  }
  const AD = V.AssetDefs = {
    add(lib, table) { for (const [n, d] of Object.entries(table)) { HAND[n] = d; LIB[n] = lib; } AD.install(Object.keys(table)); },
    install(names) { if (!I()) return; for (const n of names || Object.keys(HAND)) installOne(n); },
    of: (name) => { const e = I() && I().sprites["3d"][name]; return (e && e.meta && e.meta.defs) || derive(name); },
    names: () => Object.keys(HAND), HAND, derive,
  };
})(typeof window !== "undefined" ? window : globalThis);
