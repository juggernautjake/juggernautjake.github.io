// P5 step 5.4 — the cellar library's definitions (art3d/cellar3d.js): each colour region named by what it paints. Collision,
// attach points and the occluder suggestion are derived from the meta (art3d/defs/asset-defs.js); the cellar's structure
// pieces (floor, walls, stubs, caps, ends) become STRUCT materials later, so they're named only.
(function (root) {
  "use strict";
  const AD = root.Village && root.Village.AssetDefs; if (!AD) return;
  AD.add("cellar", {
    floor_cellar: { regions: { stone: "Packed earth and stones", fabric: "Straw" } },
    wall_cellar: { regions: { stone: "Fieldstone", contents: "Gravel", wood: "Sill and joists" } },
    front_stub_cellar: { regions: { stone: "Foundation stone", contents: "Gravel" } },
    wall_cap_cellar: { regions: { stone: "Stone top" } },
    wall_end_cellar: { regions: { stone: "Stone pier" } },
    cellar_trapdoor: { regions: { wood: "Trapdoor and frame", wood2: "Steps", stone: "Stone edge", metal: "Straps and ring", contents: "Hinges" } },
    cellar_steps: { regions: { wood: "Treads", wood2: "Stringers", fabric: "Rope rail", metal: "Brackets", contents: "Nails" } },
    root_bin: { regions: { wood: "Bins", contents: "Bark edging", contents2: "Potatoes and carrots", contents3: "Turnips", contents4: "Turnip tops", fabric: "Straw", fabric2: "Onion greens" } },
    preserve_shelf: { regions: { wood: "Shelves", ceramic: "Crocks", ceramic2: "Blue crocks", contents: "Jam and beets", contents2: "Pickles and beans", contents3: "Peaches", contents4: "Labels", metal: "Lids", fabric: "Gingham caps", fabric2: "Sacks", linen: "Lace edging" } },
    cellar_barrel: { regions: { wood: "Staves", contents: "Red apples", contents2: "Hoop shadows", contents3: "Green apples", metal: "Hoops" } },
    pickle_crock: { regions: { ceramic: "Crock", ceramic2: "Blue band", contents: "Pickles", stone: "Weight stone", fabric: "Dill" } },
    cider_barrel: { regions: { wood: "Barrel and cradle", metal: "Hoops", contents: "Tap and nails" } },
    canning_table: { regions: { wood: "Table", ceramic: "Enamel pot", ceramic2: "Crocks", metal: "Lids", metal2: "Rack", glass: "Jars", contents: "Hinges and handles" } },
    cellar_hangings: { regions: { fabric: "Ham sack, herbs and rope", fabric2: "Greens", wood: "Beam", contents: "Onions", contents2: "Peppers and ham" } },
    cellar_post: { regions: { wood: "Post", stone: "Footing stone" } },
    lantern_post: { regions: { wood: "Post", stone: "Footing stone", metal: "Lantern", metal2: "Bracket and frame", contents: "Hook", glass: "Glass", flame: "Flame" } },
    lantern_held: { regions: { metal: "Lantern", metal2: "Frame and bail", contents: "Hook", glass: "Glass", flame: "Flame" } },
    sea_chest_old: { regions: { fabric: "Painted chest", wood: "Slats", metal: "Brass fittings", contents: "Brass rod" } },
    old_tools: { regions: { wood: "Rack and handles", fabric: "Leather", fabric2: "Rope and sacking", metal: "Tool heads", metal2: "Hooks", contents: "Nails" } },
    crates: { regions: { wood: "Crates", contents: "Bark and sticks" } },
    loose_stone: { regions: { stone: "Stone", contents: "Gravel" } },
    iron_door: { regions: { stone: "Stone surround", metal: "Door", metal2: "Bands", metal3: "Lock", contents: "Hinges", contents2: "Brass rod", fabric: "Rust", glass: "Frosted glass", flame: "Glint" } },
  });
})(typeof window !== "undefined" ? window : globalThis);
