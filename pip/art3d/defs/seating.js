// P5 step 5.4 — the seating and tables library's definitions (art3d/furn-seating3d.js): each colour region named by what it
// paints. Collision, attach points and the occluder suggestion are derived from the meta (art3d/defs/asset-defs.js).
(function (root) {
  "use strict";
  const AD = root.Village && root.Village.AssetDefs; if (!AD) return;
  AD.add("seat", {
    table_side_round: { regions: { wood: "Top and tripod", linen: "Lace doily" } },
    table_side_square: { regions: { wood: "Table", metal: "Drawer knob", linen: "Lace doily" } },
    table_nightstand: { regions: { wood: "Stand", metal: "Drawer knob", contents: "Book pages", linen: "Runner" } },
    table_low: { regions: { wood: "Table", linen: "Lace doily" } },
    table_console: { regions: { wood: "Table", metal: "Drawer pulls", linen: "Lace runner" } },
    table_card: { regions: { fabric: "Baize top", contents: "Playing cards", wood: "Frame and legs", wood2: "Inlay" } },
    table_writing_desk: { regions: { contents: "Papers and letters", metal: "Pulls and hinges", wood: "Desk", linen: "Lace" } },
    table_sewing: { regions: { wood: "Table", metal: "Knobs" } },
    table_kitchen: { regions: { wood: "Table", fabric: "Checked cloth" } },
    table_dining: { regions: { fabric: "Tablecloth band", ceramic: "Plates", metal: "Cutlery", metal2: "Candlesticks", linen: "Tablecloth", wood: "Table" } },
    table_work: { regions: { wood: "Tools and trim", wood2: "Scrubbed top", fabric: "Cloth", linen: "Flour sack", paint: "Painted base", metal: "Hardware" } },
    table_child: { regions: { fabric: "Cloth", fabric2: "Doll's dress", ceramic: "Tea set", wood: "Top", paint: "Painted legs" } },
    chair_ladderback: { regions: { wood: "Frame", fabric: "Rush seat" } },
    seat_stool: { regions: { wood: "Stool" } },
    seat_bench: { regions: { wood: "Bench" } },
    chair_high: { regions: { wood: "Chair" } },
    chair_dining: { regions: { wood: "Frame", fabric: "Tie-on cushion" } },
    chair_windsor: { regions: { wood: "Chair" } },
    chair_rocking: { regions: { fabric: "Cushion", wood: "Frame and rockers" } },
    chair_armchair: { regions: { metal: "Nail heads", wood: "Legs and arm fronts", fabric: "Upholstery" } },
    chair_wing: { regions: { wood: "Legs", fabric: "Upholstery" } },
    seat_settee: { regions: { metal: "Nail heads", wood: "Show wood and legs", fabric2: "Cushion", fabric: "Upholstery" } },
    seat_footstool: { regions: { wood: "Legs", fabric: "Upholstery" } },
    seat_piano_bench: { regions: { wood: "Bench", contents: "Sheet music" } },
    seat_pew: { regions: { wood: "Pew" } },
    chair_child: { regions: { paint: "Painted frame", wood: "Seat" } },
  });
})(typeof window !== "undefined" ? window : globalThis);
