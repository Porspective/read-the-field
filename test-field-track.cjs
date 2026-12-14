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
const films = require("./sideline-marks.cjs");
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
    assert(total[1] >= 57 && total[1] > total[0]);
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
