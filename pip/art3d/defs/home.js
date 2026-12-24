// P5 step 5.4 — the home library's definitions (art3d/furn-home3d.js: washroom, kitchen, hearth, rugs, lights, decor): each
// colour region named by what it paints. Collision, attach points and the occluder suggestion are derived from the meta
// (art3d/defs/asset-defs.js).
(function (root) {
  "use strict";
  const AD = root.Village && root.Village.AssetDefs; if (!AD) return;
  const braided = { regions: { fabric: "Cream and rose braids", fabric2: "Mustard and sage braids", fabric3: "Brown, madder and rust braids", fabric4: "Indigo braids", fabric5: "Moss braid" } };
  const runner = { regions: { fabric: "Cream and rose strips", fabric2: "Rust and madder strips", fabric3: "Navy strips", fabric4: "Sage and mustard strips", fabric5: "Calico strips" } };
  const hooked = { regions: { fabric: "Flowers and corners", fabric2: "Pale flowers", fabric3: "Leaves", fabric4: "Border", fabric5: "Ground" } };
  const woven = { regions: { fabric: "Ground", fabric2: "Madder checks", fabric3: "Indigo bands", fabric4: "Moss bands", fabric5: "Mustard bands" } };
  const hearth = { regions: { wood: "Mantel and logs", stone: "Hearth and stones", stone2: "Firebrick", metal: "Brass", metal2: "Firedogs and crane" } };
  AD.add("home", {
    tub_clawfoot: { regions: { ceramic: "Enamel inside", metal: "Taps", metal2: "Claw feet", paint: "Painted outside", wood: "Bath tray", contents: "Soap", contents2: "Water" } },
    hip_bath: { regions: { metal: "Rim", paint: "Painted inside", paint2: "Painted outside", contents: "Water" } },
    washtub: { regions: { metal: "Tub", contents: "Water" } },
    toilet_pullchain: { regions: { wood: "Cistern", wood2: "Seat", metal: "Brackets", metal2: "Pipe and chain", ceramic: "Bowl", contents: "Water" } },
    commode_chair: { regions: { wood: "Chair", ceramic: "Pot" } },
    washstand_pitcher: { regions: { wood: "Washstand", stone: "Marble top", ceramic: "Pitcher and basin", ceramic2: "Blue band", linen: "Towel", fabric: "Towel stripe", metal: "Pulls", contents: "Soap" } },
    towel_rail: { regions: { wood: "Rail", linen: "Towels", ceramic: "Blue stripe", fabric: "Red stripe" } },
    mirror_wall: { regions: { glass: "Mirror", wood: "Frame", linen: "Lace" } },
    chamber_pot: { regions: { ceramic: "Pot", ceramic2: "Blue band" } },
    cookstove_iron: { regions: { metal: "Range", metal2: "Nickel trim", metal3: "Brass rail", metal4: "Copper kettle", flame: "Fire" } },
    dry_sink: { regions: { paint: "Painted cabinet", wood: "Top and pump handle", ceramic: "Crock", ceramic2: "Blue pitcher", ceramic3: "Brown jug", ceramic4: "Enamel basin", metal: "Pump and pail", glass: "Glass and shine", contents: "Apples", contents2: "Water" } },
    butter_churn: { regions: { ceramic: "Churn", ceramic2: "Brown glaze", wood: "Dasher and lid" } },
    flour_bin: { regions: { wood: "Lid", paint: "Painted bin", metal: "Scoop and hinges" } },
    water_barrel: { regions: { wood: "Staves", metal: "Hoops", metal2: "Dipper", contents: "Water" } },
    kitchen_counter: { regions: { wood: "Work table", ceramic: "Crock", ceramic2: "Brown bowl", ceramic3: "Graniteware", metal: "Pan", contents: "Dough" } },
    icebox: { regions: { wood: "Cabinet", metal: "Latches and hinges", metal2: "Zinc lining", glass: "Ice", contents: "Butter", ceramic: "Crock" } },
    spice_rack: { regions: { wood: "Rack", ceramic: "Blue jars", metal: "Tins", contents: "Labels", fabric: "Red and brown spices", fabric2: "Green herbs", fabric3: "Mustard spice", glass: "Glass", paint: "Painted rail" } },
    pots_rack: { regions: { metal: "Rack and skillet", metal2: "Copper pots", metal3: "Tin pans", ceramic: "Graniteware pot" } },
    fireplace: hearth,
    fireplace_fire: hearth,
    fireplace_tools: { regions: { metal: "Handles", metal2: "Tools and stand", fabric: "Brush bristles" } },
    log_basket: { regions: { wood: "Logs", fabric: "Basket", fabric2: "Kindling bark" } },
    firescreen: { regions: { metal: "Frame", metal2: "Mesh" } },
    rug_braided_s: braided, rug_braided_m: braided, rug_braided_l: braided,
    rug_runner_s: runner, rug_runner_l: runner,
    rug_hooked_m: hooked, rug_hooked_l: hooked,
    rug_woven_s: woven, rug_woven_m: woven, rug_woven_l: woven,
    lamp_table: { regions: { glass: "Chimney and font", fabric: "Wick", metal: "Base and burner" } },
    lamp_hanging: { regions: { ceramic: "Shade", metal: "Frame and chains", glass: "Chimney" } },
    candlestick_brass: { regions: { contents: "Candle", metal: "Candlestick" } },
    candlestick_pair: { regions: { metal: "Candlesticks", contents: "Candles" } },
    chamberstick: { regions: { ceramic: "Enamel dish", contents: "Candle" } },
    lantern_tin: { regions: { metal: "Lantern" } },
    chandelier_candle: { regions: { metal: "Arms", contents: "Candles", wood: "Hub" } },
    clock_grandfather: { regions: { wood: "Case", metal: "Pendulum and finials", fabric: "Moon dial", linen: "Dial" } },
    clock_mantel: { regions: { wood: "Case", metal: "Bezel and feet", linen: "Dial" } },
    picture_portrait_pa: { regions: { wood: "Frame", contents: "Tintype", linen: "Mat" } },
    picture_portrait_ma: { regions: { metal: "Frame", contents: "Tintype", linen: "Mat" } },
    picture_landscape_farm: { regions: { wood: "Frame", fabric: "Sky", fabric2: "Fields", fabric3: "Wheat", fabric4: "Fences", paint: "Barn" } },
    picture_landscape_sea: { regions: { wood: "Frame", fabric: "Sky", fabric2: "Sea", fabric3: "Hull", linen: "Sails" } },
    picture_landscape_hills: { regions: { metal: "Frame", fabric: "Sunset", fabric2: "Far hills", fabric3: "Near hills", fabric4: "Sun" } },
    picture_flowers: { regions: { metal: "Frame", fabric: "Red flowers", fabric2: "Pink flowers", fabric3: "Yellow flowers", contents: "Leaves", ceramic: "Vase" } },
    sampler_alphabet: { regions: { wood: "Frame", fabric: "Red letters", fabric2: "Blue letters", fabric3: "Green border", linen: "Linen ground" } },
    sampler_home: { regions: { wood: "Frame", linen: "Linen ground", fabric: "Letters", fabric2: "Hearts", fabric3: "Vines", fabric4: "Flowers" } },
    mirror_pier: { regions: { metal: "Gilt frame", glass: "Mirror" } },
    plant_fern: { regions: { contents: "Fern", ceramic: "Pot" } },
    plant_geranium: { regions: { contents: "Leaves", contents2: "Flowers", ceramic: "Pot" } },
    spinning_wheel: { regions: { fabric: "Fleece", wood: "Wheel and frame", linen: "Yarn" } },
    loom_floor: { regions: { wood: "Loom", linen: "Warp", metal: "Reed", fabric: "Weaving", fabric2: "Yarn" } },
    basket_market: { regions: { fabric: "Basket", fabric2: "Cloth", linen: "Napkin", contents: "Eggs", contents2: "Apples" } },
    basket_laundry: { regions: { fabric: "Basket", fabric2: "Red cloth", fabric3: "Calico", linen: "Sheets" } },
    crock_large: { regions: { ceramic: "Crock", fabric: "Cabbage leaves" } },
    crock_jug: { regions: { ceramic: "Brown glaze", ceramic2: "Jug", wood: "Cork" } },
    crock_butter: { regions: { ceramic: "Crock", ceramic2: "Blue band" } },
    sewing_machine: { regions: { wood: "Cabinet", metal: "Machine and treadle", metal2: "Nickel trim", fabric: "Belt and spool" } },
    globe: { regions: { contents: "Oceans", contents2: "Land", linen: "Ice caps", wood: "Stand" } },
  });
})(typeof window !== "undefined" ? window : globalThis);
