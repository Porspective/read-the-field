// Manually estimated helmet centers every half-second on the bundled clips.
// Give each tracker just its initial mark and scale. No later labels, detector
// boxes, re-seeding or play metadata are supplied to the tracking loop.
"use strict";
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const path = require("node:path");
const FieldTrack = require("./field-track.js");
const Legacy = require("./tracker.js");
const PanMeter = require("./motion.js");
const films = [
  [
    "buffalo",
    1024,
    492,
    [
      [
        [445, 246, 91],
        [452, 241],
        [457, 243],
        [447, 241],
        [443, 231],
        [447, 226],
        [428, 232],
        [376, 229],
        [331, 241],
        [269, 215],
        [264, 190],
      ],
    ],
  ],
  [
    "ucf",
    1024,
    530,
    [
      [
        [324, 290, 82],
        [329, 292],
        [344, 302],
        [365, 304],
        [363, 294],
        [360, 289],
        [355, 285],
        [387, 276],
        [454, 264],
        [508, 256],
        [522, 253],
      ],
      [
        [503, 333, 96],
        [505, 338],
        [518, 350],
        [539, 352],
        [537, 341],
        [534, 337],
        [526, 330],
        [547, 322],
        [614, 325],
        [716, 318],
        [793, 306],
      ],
      [
        [478, 268, 85],
        [473, 277],
        [475, 300],
        [496, 304],
        [491, 295],
        [487, 291],
        [481, 284],
        [475, 279],
        [491, 269],
        [530, 260],
        [540, 255],
      ],
      // Near receiver crosses the down marker. Keep the difficult case.
      [
        [407, 322, 101],
        [410, 327],
        [422, 337],
        [445, 340],
        [441, 330],
        [439, 325],
        [433, 326],
        [492, 321],
        [575, 320],
        [618, 318],
        [621, 311],
      ],
    ],
  ],
  [
    "ridley",
    960,
    540,
    [
      [
        [270, 56, 206],
        [305, 88],
        [350, 81],
        [400, 90],
        [428, 72],
        [578, 87],
        [670, 84],
        [572, 141],
        [486, 188],
        [481, 203],
        [400, 225],
      ],
    ],
  ],
];
async function evaluate([key, w, h, paths], stride) {
  const ff = spawn(
    "ffmpeg",
    [
      "-loglevel",
      "error",
      "-i",
      path.join(__dirname, "clips", key + ".webm"),
      "-frames:v",
      "151",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgba",
      "-",
    ],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  const exit = new Promise((resolve, reject) => {
    ff.on("error", reject);
    ff.on("close", resolve);
  });
  const frame = Buffer.alloc(w * h * 4),
    pan = new PanMeter(w, h);
  let offset = 0,
    i = 0,
    runs;
  for await (const chunk of ff.stdout) {
    let start = 0;
    while (start < chunk.length) {
      const copied = chunk.copy(frame, offset, start);
      start += copied;
      offset += copied;
      if (offset !== frame.length) continue;
      offset = 0;
      const idx = i++;
      if (idx % stride) continue;
      const t = idx / 30,
        shift = pan.read(frame, t);
      if (idx === 0) {
        runs = [Legacy, FieldTrack].map((Type) =>
          paths.map(([[x, y, hint]]) => ({
            m: new Type(frame, w, h, x, y, 0, Type === Legacy ? false : hint),
            hits: 0,
          })),
        );
        continue;
      }
      for (const group of runs)
        for (const [j, run] of group.entries()) {
          const p = run.m?.step(frame, t, [], shift);
          if (!p || p.lost) {
            run.m = null;
            continue;
          }
          if (idx % 15 === 0 && !p.predicted) {
            const [x, y] = paths[j][idx / 15];
            if (Math.hypot(x - p.x, y - p.y) <= 18) run.hits++;
          }
        }
    }
  }
  assert.equal(await exit, 0);
  assert.equal(i, 151);
  console.log(
    key,
    30 / stride,
    "fps, prior and current matches",
    runs.map((group) => group.map((r) => r.hits)),
  );
  return runs.map((group) => group.reduce((v, r) => v + r.hits, 0));
}
(async () => {
  for (const stride of [1, 3]) {
    const total = [0, 0];
    for (const film of films) {
      const scores = await evaluate(film, stride);
      scores.forEach((v, j) => (total[j] += v));
    }
    console.log("Matched out of 60:", total);
    assert(total[1] >= 48 && total[1] > total[0]);
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
