// Decode the three fixed edits in order so scrubbing, slow motion and dropped
// frames all show the same tracks. Marks are [frame, helmet x, helmet y].
// Restarts are hand corrections, never guesses for a hidden player.
"use strict";
const { spawn } = require("node:child_process"),
  fs = require("node:fs");
const FieldTrack = require("./field-track.js"),
  PanMeter = require("./motion.js"),
  FeatureTrack = require("./tracker.js");
const reels = {
  buffalo: [
    1024,
    492,
    [
      ["CHI  #4", 91, [[0, 446, 245], [249]]],
      [
        "#26  SINGLETARY",
        66,
        [
          [102, 783, 226],
          [174, 693, 200],
          [195, 660, 190],
          [214, 684, 181],
          [223, 666, 194],
          [241, 662, 223],
          [262, 649, 260],
          [274, 632, 367],
          [290, 680, 308],
        ],
      ],
      ["CHI  #94", 80, [[0, 700, 241], [37, 704, 241], [192]]],
      [
        "CHI",
        76,
        [
          [0, 344, 232],
          [37, 345, 236],
        ],
      ],
      [
        "BUF",
        68,
        [
          [0, 555, 234],
          [37, 561, 240],
        ],
      ],
      [
        "CHI",
        74,
        [
          [0, 275, 234],
          [37, 283, 243],
        ],
      ],
      ["BUF", 70, [[0, 631, 255], [37, 636, 258], [108]]],
      [
        "BUF",
        70,
        [
          [0, 361, 222],
          [37, 366, 230],
        ],
      ],
      [
        "CHI",
        80,
        [
          [0, 587, 261],
          [37, 594, 263],
        ],
      ],
      ["CHI", 66, [[0, 239, 231], [37, 237, 236], [91]]],
      [
        "BUF  #15",
        106,
        [[150, 890, 197], [193, 830, 190], [224, 553, 158], [230]],
      ],
      [
        "CHI  #33",
        99,
        [
          [151, 919, 201],
          [195, 842, 193],
          [224, 610, 168],
          [252, 543, 171],
          [267],
        ],
      ],
      ["CHI", 80, [[150, 533, 169], [180, 549, 197], [192]]],
    ],
  ],
  smu: [
    1152,
    450,
    [
      [
        "3  BRINSON",
        66,
        [
          [0, 697, 224],
          [45, 642, 228],
        ],
        true,
      ],
      [
        "8  KNIGHT",
        36,
        [
          [0, 610, 140],
          [45, 573, 151],
        ],
        true,
      ],
      [
        "4  MACK",
        59,
        [
          [0, 652, 230],
          [45, 619, 227],
        ],
        true,
      ],
      [
        "7  JENNINGS",
        53,
        [
          [0, 765, 176],
          [45, 791, 168],
        ],
        true,
      ],
      ["SMU", 49, [[0, 796, 182], [41]]],
      ["LOU", 43, [[0, 537, 187], [47]]],
      ["SMU", 40, [[0, 647, 156], [34]]],
      ["LOU", 44, [[0, 483, 164], [50]]],
    ],
  ],
  ucf: [
    1024,
    530,
    [
      ["UCF  SLOT", 82, [[0, 324, 290]]],
      ["FAU", 96, [[0, 503, 333]]],
      ["FAU", 85, [[0, 478, 268]]],
      ["UCF", 101, [[0, 407, 322], [130]]],
      ["UCF", 59, [[0, 224, 214], [124]]],
      ["FAU", 55, [[0, 660, 213], [130]]],
      ["UCF", 45, [[0, 324, 223], [118]]],
      ["FAU", 54, [[0, 510, 244], [115]]],
    ],
  ],
};
async function extract(key, [w, h, seeds]) {
  const ff = spawn(
    "ffmpeg",
    [
      "-loglevel",
      "error",
      "-i",
      key === "smu" ? "sample.webm" : "clips/" + key + ".webm",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgba",
      "-",
    ],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  const exit = new Promise((yes, no) => {
    ff.once("close", yes);
    ff.once("error", no);
  });
  const image = Buffer.alloc(w * h * 4),
    meter = new PanMeter(w, h);
  const matches = [],
    frames = [];
  let offset = 0;
  for await (const chunk of ff.stdout) {
    let a = 0;
    while (a < chunk.length) {
      const n = chunk.copy(image, offset, a);
      a += n;
      offset += n;
      if (offset < image.length) continue;
      offset = 0;
      const i = frames.length,
        t = i / 30,
        pan = meter.read(image, t),
        peers = [];
      const row = [Math.round(pan.x), Math.round(pan.y), pan.segment];
      for (const [j, [, size, marks, fine]] of seeds.entries()) {
        const mark = marks.find((m) => m[0] === i);
        if (mark)
          matches[j] =
            mark.length === 1
              ? null
              : fine
                ? new FeatureTrack(image, w, h, mark[1], mark[2], t, size < 40)
                : new FieldTrack(image, w, h, mark[1], mark[2], t, size);
        const m = matches[j];
        const p = mark ? m : m?.step(image, t, peers, pan);
        if (!p || p.lost) {
          matches[j] = null;
          row.push(null);
          continue;
        }
        if (!p.predicted) peers.push(m);
        row.push([p.x, p.y, ...(p.predicted ? [1] : mark ? [2] : [])]);
      }
      frames.push(row);
    }
  }
  if ((await exit) !== 0 || !frames.length)
    throw Error("Could not decode " + key);
  return { w, h, targets: seeds.map(([title, size]) => [title, size]), frames };
}
(async () => {
  const out = {};
  for (const [name, setup] of Object.entries(reels)) {
    const data = (out[name] = await extract(name, setup));
    console.log(name, data.frames.length, "frames");
    if (process.env.DEBUG)
      for (let f = 0; f < data.frames.length; f += 15)
        console.log(
          f,
          data.frames[f]
            .slice(3)
            .map((b) => (b ? b.join(",") : "-"))
            .join(" "),
        );
  }
  fs.writeFileSync("duel-tracks.json", JSON.stringify(out) + "\n");
})();
