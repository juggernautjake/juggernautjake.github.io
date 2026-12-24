// P5 step 5.4 — the big pieces and storage library's definitions (art3d/furn-big3d.js): each colour region named by what it
// paints. Collision, attach points and the occluder suggestion are derived from the meta (art3d/defs/asset-defs.js).
(function (root) {
  "use strict";
  const AD = root.Village && root.Village.AssetDefs; if (!AD) return;
  const glass = "Glass and shine";
  AD.add("big", {
    bed_single: { regions: { wood: "Bedstead", linen: "Sheets and pillow", glass } },
    bed_double: { regions: { wood: "Bedstead", linen: "Sheets and pillows", glass } },
    bed_iron: { regions: { linen: "Sheets and pillow", metal: "Iron bedstead", metal2: "Brass knobs and medallions", metal3: "Iron rails", glass } },
    bed_trundle: { regions: { linen: "Sheets and pillow", wood: "Bed frame", metal: "Casters", glass } },
    cradle_rocking: { regions: { wood: "Cradle", linen: "Sheet and pillow", glass } },
    chest_pips: { regions: { wood: "Chest", wood2: "Lid lining frame", metal: "Bands", metal2: "Lock plate", metal3: "Handles and rivets", contents: "Lining", glass, fabric: "Red scarf" } },
    chest_blanket: { regions: { paint: "Painted chest", metal: "Iron straps and handles", metal2: "Lock plate", linen: "Blankets", wood: "Worn edges", glass } },
    chest_cedar: { regions: { wood: "Cedar chest", metal: "Brass trim", linen: "Linens", fabric: "Folded quilt", fabric2: "Ribbon", glass, contents: "Keepsake box" } },
    trunk_sea: { regions: { contents: "Painted trunk", contents2: "Canvas and papers", metal: "Bands", metal2: "Brass corners and lock", wood: "Slats", fabric: "Rope handles", fabric2: "Leather straps", glass } },
    strongbox: { regions: { wood: "Box", metal: "Iron bands", metal2: "Padlock", metal3: "Gold coins", fabric: "Velvet lining", fabric2: "Rope", glass } },
    armoire: { regions: { wood: "Armoire", fabric: "Rose dress", fabric2: "Coat and boots", fabric3: "Blue dress", fabric4: "White dress", fabric5: "Sage dress", metal: "Keyhole and pulls", metal2: "Hinges", linen: "Folded linen", contents: "Shawl", glass } },
    dresser_bureau: { regions: { wood: "Dresser", wood2: "Drawer knobs", linen: "Lace runner", glass } },
    vanity_mirror: { regions: { wood: "Vanity", glass: "Mirror", metal: "Brushes and pulls", fabric: "Ribbon", linen: "Runner", ceramic: "Jar and bottles" } },
    drawers_tall: { regions: { wood: "Chest of drawers", glass } },
    linen_press: { regions: { wood: "Linen press", metal: "Pulls and escutcheons", glass } },
    pie_safe: { regions: { paint: "Painted case", metal: "Punched tin panels", wood: "Worn edges", wood2: "Shelves", glass } },
    china_hutch: { regions: { wood: "Hutch", contents: "Burl panels", ceramic: "Plates", metal: "Pulls", glass: "Glass doors", fabric: "Willow pattern" } },
    bookshelf_tall: { regions: { wood: "Shelves", contents: "Teal and blue books", contents2: "Brown and red books", contents3: "Plum books", contents4: "Tan books and plant", contents5: "Black and oxblood books", metal: "Candlestick", ceramic: "Crock", glass } },
    bookshelf_short: { regions: { wood: "Shelves", contents: "Red books", contents2: "Tan books", contents3: "Green books", contents4: "Blue and plum books", contents5: "Black books", glass } },
    pantry_shelves: { regions: { wood: "Shelves", fabric: "Gingham jar caps", fabric2: "Baskets and rope", fabric3: "Willow basket", contents: "Flour and eggs", contents2: "Blackberry jam", contents3: "Pickles and peaches", contents4: "Jam and apples", linen: "Sacks", glass: "Jars", ceramic: "Crocks", metal: "Tins" } },
    hall_tree: { regions: { wood: "Hall tree", glass: "Mirror", fabric: "Coat", fabric2: "Straw hat", fabric3: "Cap and scarf", contents: "Shawl", metal: "Hooks", linen: "Bench cushion" } },
    coat_rack: { regions: { wood: "Pole and pegs", fabric: "Coat", fabric2: "Scarf", contents: "Umbrella", contents2: "Satchel", glass, linen: "Shawl" } },
    umbrella_stand: { regions: { ceramic: "Crock", wood: "Cane and handles", contents: "Umbrella", contents2: "Second umbrella", fabric: "Blue band", glass } },
    piano_upright: { regions: { wood: "Case", contents: "Black keys", contents2: "Keys, music and candles", metal: "Sconces and pedals", fabric: "Fretwork silk and felt", glass } },
    piano_spinet: { regions: { wood: "Case", contents: "Black keys", contents2: "Keys and music", contents3: "Burl panel", fabric: "Felt", metal: "Pedals and hinges", glass } },
    piano_grand: { regions: { wood: "Case", wood2: "Soundboard", metal: "Gilt trim and pedals", metal2: "Iron frame", contents: "Black keys", contents2: "Keys and music", glass, fabric: "Felt" } },
    organ_pump: { regions: { wood: "Case", glass: "Mirror", fabric: "Felt", fabric2: "Stop knobs", fabric3: "Pedal carpet", contents: "Keys, music and candles", contents2: "Black keys" } },
  });
})(typeof window !== "undefined" ? window : globalThis);
