// GrandPip's other banjo tunes (besides the theme, "Homestead Hoedown", which lives in village-audio.js). Each is a
// whole tune played once through (it loops cleanly if played again), in the same plucked banjo voice and arrangement
// style as the theme, but with its own melody, harmony, meter and speed. Load before shared/village-audio.js.
//   melody bars: [note, eighths]; "R" = rest; "^A5" = a hammer-on (a quick grace a whole step below, then the note)
//   style "waltz": oom-pah-pah (bass on 1, the chord brushed on 2 and 3, a soft arpeggio between), 6 eighths a bar
//   style "reel":  a driving forward roll on every eighth, the bass on 1 and 3, a damped "chop" on 2 and 4, 8 eighths a bar
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const list = [
    // The old sea-song he hums: slow and wistful, E minor leaning to G, the big leap up and the long fall home.
    // 3/4 at 72 BPM, 8 bars (20 s).
    {
      id: "waltz", name: "Harbor Lights Waltz", meter: "3/4", bpm: 72, key: "E minor", style: "waltz", epb: 6, melVol: 0.22, melLen: 2.0,
      vibe: "slow, wistful, nostalgic: an old sailor's waltz by the fire",
      mel: [
        [["B4", 3], ["A4", 1], ["G4", 2]],
        [["E5", 4], ["D5", 1], ["C5", 1]],
        [["B4", 2], ["D5", 2], ["G5", 2]],
        [["F#5", 4], ["E5", 1], ["D5", 1]],
        [["G5", 3], ["F#5", 1], ["E5", 2]],
        [["A4", 2], ["C5", 2], ["E5", 2]],
        [["D#5", 3], ["E5", 1], ["F#5", 2]],
        [["E5", 4], ["R", 2]],
      ],
      chords: ["Em", "C", "G", "D", "Em", "Am", "B7", "Em"],
      // [three notes brushed on 2 and 3, then three rippled between]
      roll: { Em: ["E3", "G3", "B3", "E4", "G4", "B3"], C: ["C3", "E3", "G3", "C4", "E4", "G3"], G: ["G3", "B3", "D4", "G4", "B3", "D4"],
        D: ["D3", "F#3", "A3", "D4", "F#4", "A3"], Am: ["A3", "C4", "E4", "A4", "C4", "E4"], B7: ["B2", "D#3", "A3", "B3", "F#4", "D#4"] },
      bass: { Em: ["E2", "B2"], C: ["C2", "G2"], G: ["G2", "D2"], D: ["D2", "A2"], Am: ["A2", "E2"], B7: ["B2", "F#2"] },
    },
    // A fast, bright, rollicking bluegrass breakdown: hammer-ons that cluck like hens, runs up and down the A chord, a
    // shave-and-a-haircut finish. Cut-time feel, 4/4 at 152 BPM, 12 bars (19 s).
    {
      id: "breakdown", name: "Chicken Coop Breakdown", meter: "4/4 (cut time)", bpm: 152, key: "A major", style: "reel", epb: 8, melVol: 0.23, melLen: 0.8, drone: "A4",
      vibe: "fast, bright, driving: a foot-stomping barn-dance breakdown",
      mel: [
        [["E5", 1], ["F#5", 1], ["^A5", 1], ["R", 1], ["A5", 1], ["F#5", 1], ["E5", 1], ["C#5", 1]],
        [["A4", 1], ["C#5", 1], ["E5", 1], ["C#5", 1], ["A4", 2], ["R", 1], ["E5", 1]],
        [["F#5", 1], ["A5", 1], ["F#5", 1], ["D5", 1], ["F#5", 1], ["A5", 1], ["^B5", 2]],
        [["A5", 1], ["F#5", 1], ["E5", 1], ["C#5", 1], ["^E5", 1], ["^E5", 1], ["R", 2]],
        [["E5", 1], ["F#5", 1], ["^A5", 1], ["R", 1], ["A5", 1], ["F#5", 1], ["E5", 1], ["C#5", 1]],
        [["B4", 1], ["D5", 1], ["E5", 1], ["G#5", 1], ["^B5", 2], ["G#5", 1], ["E5", 1]],
        [["C#6", 1], ["B5", 1], ["A5", 1], ["E5", 1], ["C#5", 1], ["E5", 1], ["A5", 2]],
        [["G#5", 1], ["F#5", 1], ["E5", 1], ["D5", 1], ["B4", 1], ["D5", 1], ["E5", 2]],
        [["D5", 1], ["F#5", 1], ["A5", 1], ["D6", 1], ["A5", 1], ["F#5", 1], ["D5", 2]],
        [["C#5", 1], ["E5", 1], ["A5", 1], ["C#6", 1], ["A5", 1], ["E5", 1], ["C#5", 2]],
        [["B4", 1], ["E5", 1], ["G#5", 1], ["B5", 1], ["D6", 1], ["B5", 1], ["G#5", 1], ["E5", 1]],
        [["A5", 2], ["E5", 1], ["E5", 1], ["F#5", 2], ["^A5", 2]],
      ],
      chords: ["A", "A", "D", "A", "A", "E", "A", "E", "D", "A", "E", "A"],
      roll: { A: ["A3", "C#4", "E4", "A3", "C#4", "E4", "A3", "C#4"], D: ["D4", "F#4", "A4", "D4", "F#4", "A4", "D4", "F#4"], E: ["E3", "G#3", "B3", "E3", "G#3", "B3", "E3", "G#3"] },
      bass: { A: ["A2", "E2"], D: ["D2", "A2"], E: ["E2", "B2"] },
    },
  ];
  V.Tunes = { list, ids: ["theme", ...list.map((t) => t.id)] };
})(typeof window !== "undefined" ? window : globalThis);
