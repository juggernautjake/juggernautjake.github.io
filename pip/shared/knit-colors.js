// Mom's knitting comes in every color and style: collectible pieces. One table, read by the wardrobe (the items and the
// 3D material swaps), the 3D rig (its palette, also inside the web workers), the 2D art (its recolors), the pocket icons
// and the ground sprites, so a "red two-tone hat" looks the same everywhere, in both styles.
//   A collectible is a kind string "<garment>~<color>~<style>", e.g. "hat~red~twotone" (inventory entries and world
//   objects carry it as .variant next to the plain garment kind: { kind: "hat", variant: "hat~red~twotone" }).
//   Village.Knit.COLORS[id] = { name, hex, w }   ·   STYLES[id] = { name, w }   ·   GARMENTS[base] = { name, styles }
//   Knit.kind(base, color, style) · Knit.parse(kind) → { base, color, style } | null · Knit.canon(kind) (old plain kinds
//   "hat" → the variant they always were) · Knit.look(kind) → its colors (hex ramps + the rig material ids)
//   Knit.rig(kind) → the wardrobe's rig entry (gear + material swaps) · Knit.roll(base, have?) → a random variant (rarer
//   ones less often) · Knit.rarity(kind) → { id, name, stars } · Knit.all(base?) · Knit.name(kind) → "Red two-tone hat"
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  // w: how often she happens to knit that color (common 10, uncommon 5, rare 2)
  const COLORS = {
    red: { name: "Red", hex: "#e65f5f", w: 10 }, orange: { name: "Orange", hex: "#f0954a", w: 5 }, gold: { name: "Mustard", hex: "#e6b040", w: 10 },
    green: { name: "Green", hex: "#6cc07a", w: 10 }, mint: { name: "Mint", hex: "#94dcbc", w: 5 }, teal: { name: "Teal", hex: "#4cb8b0", w: 5 },
    sky: { name: "Sky blue", hex: "#8cc4ee", w: 5 }, blue: { name: "Blue", hex: "#6f8fd8", w: 10 }, purple: { name: "Purple", hex: "#9a7ad8", w: 2 },
    pink: { name: "Pink", hex: "#f08ab8", w: 5 }, plum: { name: "Plum", hex: "#9a4a7e", w: 2 }, brown: { name: "Brown", hex: "#a0724a", w: 10 },
    charcoal: { name: "Charcoal", hex: "#5e5c6c", w: 5 }, cream: { name: "Cream", hex: "#f4f0ea", w: 10 },
  };
  // the styles: all one color (a darker shade of it for the ribbing), cream trim (brims, stripes, cuffs), a second color
  // for the trim, and (hats only, the rarest) a big pom-pom on top in a second color
  const STYLES = { solid: { name: "solid", w: 6 }, cream: { name: "cream-trim", w: 5 }, twotone: { name: "two-tone", w: 3 }, pompom: { name: "pom-pom", w: 1.5 } };
  const PARTNER = { red: "gold", orange: "teal", gold: "red", green: "gold", mint: "pink", teal: "orange", sky: "cream", blue: "gold", purple: "pink", pink: "purple", plum: "mint", brown: "orange", charcoal: "red", cream: "blue" };
  // what Mom knits, and which styles show on it (felted boots are one color all over)
  const GARMENTS = {
    hat: { name: "hat", styles: ["solid", "cream", "twotone", "pompom"] }, scarf: { name: "scarf", styles: ["solid", "cream", "twotone"] },
    sweater: { name: "sweater", styles: ["solid", "cream", "twotone"] }, pants: { name: "pants", styles: ["solid", "cream", "twotone"] },
    mittens: { name: "mittens", styles: ["solid", "cream", "twotone"] }, boots: { name: "felted boots", styles: ["solid"] },
    // (a button-up cardigan over his tunic, long sleeves, a trim placket and buttons; a sleeveless knitted vest)
    cardigan: { name: "cardigan", styles: ["solid", "cream", "twotone"] }, vest: { name: "vest", styles: ["solid", "cream", "twotone"] },
  };
  // the plain pieces from before the collection: the variant each one always looked like
  const LEGACY = { hat: "hat~gold~cream", scarf: "scarf~blue~cream", sweater: "sweater~green~cream", pants: "pants~purple~cream", mittens: "mittens~green~cream", boots: "boots~brown~solid", cardigan: "cardigan~blue~cream", vest: "vest~green~cream" };
  // pieces that are NOT colour variants: the Moonsteel helm and mail (tailoring's steel blueprints) are one fixed
  // metallic look. look(k) gives them the same shape of answer (so the knitting on Mom's needles, the held piece and the
  // icons just work), roll(k) knits exactly that, and parse/canon/all/rarity leave them alone (no "~", not a GARMENT).
  const STEEL = ["#ccd8ee", "#9dadcc", "#6f7e9f", "#414a68"], STEEL_DK = ["#a4b2d0", "#7b8aad", "#56638a", "#333b58"], RIM = ["#b8daff", "#86b6ec", "#5a86c2", "#34508a"];
  const steelLook = (base) => ({ base, kind: base, color: "moonsteel", style: "steel", fixed: true, main: STEEL[1], trim: RIM[1], pom: RIM[1], mainR: STEEL, trimR: RIM, pomR: RIM, mainDkR: STEEL_DK,
    mainMat: "moonsteel", mainDkMat: "moonsteelDk", trimMat: "moonsteelRim", pomMat: "moonsteelRim" });
  const FIXED = { steelHelm: { name: "Moonsteel helm", look: steelLook("steelHelm") }, steelMail: { name: "Moonsteel mail shirt", look: steelLook("steelMail") } };
  const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const toHex = (c) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
  const mix = (a, b, k) => toHex(hx(a).map((v, i) => v + (hx(b)[i] - v) * k));
  // 4 shades like the rig's palette: a highlight, the color, a shade, a deep shade (toward plum, as the rig's are)
  const ramp = (h) => [mix(h, "#ffffff", 0.35), h, mix(h, "#2a1c3a", 0.3), mix(h, "#1d1630", 0.58)];
  const dark = (h) => mix(h, "#2a1c3a", 0.16);
  const trimOf = (color, style) => (style === "cream" || style === "pompom" ? (color === "cream" ? PARTNER.cream : "cream") : style === "twotone" ? PARTNER[color] ?? "cream" : color);
  const kind = (base, color, style = "solid") => `${base}~${color}~${style}`;
  const valid = (b, c, s) => Boolean(GARMENTS[b] && COLORS[c] && STYLES[s] && GARMENTS[b].styles.includes(s) && !(c === "cream" && s === "cream"));
  const parse = (k) => { const m = /^([a-z]+)~([a-z]+)~([a-z]+)$/.exec(String(k)); return m && valid(m[1], m[2], m[3]) ? { base: m[1], color: m[2], style: m[3] } : null; };
  const canon = (k) => (parse(k) ? k : LEGACY[k] ?? null);
  const all = (only) => Object.entries(GARMENTS).filter(([b]) => !only || b === only).flatMap(([b, g]) => Object.keys(COLORS).flatMap((c) => g.styles.filter((s) => valid(b, c, s)).map((s) => kind(b, c, s))));
  const name = (k) => { if (FIXED[k]) return FIXED[k].name; const p = parse(canon(k) ?? ""); if (!p) return k; const g = GARMENTS[p.base]; return `${COLORS[p.color].name} ${g.styles.length > 1 && p.style !== "solid" ? STYLES[p.style].name + " " : ""}${g.name}`; };
  const weight = (p) => COLORS[p.color].w * STYLES[p.style].w;
  const TIERS = [{ id: "common", name: "Common", stars: 1, min: 40 }, { id: "uncommon", name: "Uncommon", stars: 2, min: 15 }, { id: "rare", name: "Rare", stars: 3, min: 6 }, { id: "veryrare", name: "Very rare", stars: 4, min: 0 }];
  const rarity = (k) => { const p = parse(canon(k) ?? ""); if (!p) return TIERS[0]; const w = weight(p); return TIERS.find((t) => w >= t.min); };
  // a random piece of that garment (weighted, so the rare ones are rare); one he already has gets one re-roll
  function roll(base, have, rnd = Math.random) {
    if (FIXED[base]) return base;   // (Moonsteel pieces have one look only)
    if (!GARMENTS[base]) return null;
    const list = all(base).map((k) => [k, weight(parse(k))]), total = list.reduce((n, [, w]) => n + w, 0);
    const one = () => { let r = rnd() * total; for (const [k, w] of list) if ((r -= w) <= 0) return k; return list[list.length - 1][0]; };
    let k = one(); if (have?.has?.(k) && rnd() < 0.6) k = one();
    return k;
  }
  // everything a drawing needs: the main color and the trim (solid: a darker shade of the main), the pom-pom's, their
  // hex ramps, and the 3D material ids (k_<color>, k_<color>Dk, made by art3d/family-rig.js from this table)
  const looks = {};
  function look(k) {
    if (FIXED[k]) return FIXED[k].look;
    const c0 = canon(k); if (!c0) return null; if (looks[c0]) return looks[c0];
    const p = parse(c0), main = COLORS[p.color].hex, tId = trimOf(p.color, p.style), solid = p.style === "solid";
    const trim = solid ? dark(main) : COLORS[tId].hex, pomId = PARTNER[p.color] ?? "cream", pom = COLORS[pomId].hex;
    return (looks[c0] = { ...p, kind: c0, main, trim, pom, mainR: ramp(main), trimR: ramp(trim), pomR: ramp(pom), mainDkR: ramp(dark(main)),
      mainMat: "k_" + p.color, mainDkMat: "k_" + p.color + "Dk", trimMat: solid ? "k_" + p.color + "Dk" : "k_" + tId, pomMat: "k_" + pomId });
  }
  // the wardrobe's rig entry for a piece (wardrobe.js ITEMS[...].rig): the gear it draws and the materials it recolors
  function rig(k) {
    const L = look(k); if (!L) return null;
    switch (L.base) {
      case "hat": return { hat: L.style === "pompom" ? "beaniePom" : "beanie", hair: "tucked", swap: { hatMain: L.mainMat, hatTrim: L.trimMat, hatPom: L.pomMat } };
      case "scarf": return { neck: "knitScarf", swap: { scarfMain: L.mainMat, scarfTrim: L.trimMat } };
      case "sweater": return { swap: { burlap: L.mainMat, burlapDk: L.mainDkMat, roll: L.trimMat } };
      case "pants": return { swap: { trousers: L.mainMat, cuff: L.trimMat, patch: L.style === "twotone" ? L.trimMat : L.mainDkMat } };
      case "mittens": return { hands: "mittens", swap: { mittMain: L.mainMat, mittTrim: L.trimMat } };
      case "boots": return { swap: { shoes: L.mainMat } };
      case "cardigan": return { body: "knitCardigan", swap: { burlap: L.mainMat, burlapDk: L.mainDkMat, roll: L.trimMat, rope: L.mainDkMat, ropeDk: L.mainDkMat, cardTrim: L.trimMat, cardBtn: L.pomMat } };
      case "vest": return { body: "knitVest", swap: { vestMain: L.mainMat, vestDk: L.mainDkMat, vestTrim: L.trimMat } };
    }
    return null;
  }
  V.Knit = { FIXED, STEEL, STEEL_DK, RIM, COLORS, STYLES, PARTNER, GARMENTS, LEGACY, TIERS, ramp, mix, dark, trimOf, kind, parse, canon, all, name, rarity, roll, look, rig };
})(typeof window !== "undefined" ? window : globalThis);
