"use strict";
const { spawn } = require("node:child_process");
const path = require("node:path");
const assert = require("node:assert/strict");
const Overhead = require("./overhead.js");

const w = 1152,
  h = 648;

// Identity is assigned once by nearest opening annotation. A later measurement
// must be near that same player AND closer to them than any other labeled player.
// A null reference means the player's center is out of shot at this checkpoint.
function score(log, marks) {
  const ids = marks[0].map(([x, y]) => {
    const distances = log[0].map((p) => Math.hypot(p.x - x, p.y - y));
    assert(Math.min(...distances) < 10);
    return distances.indexOf(Math.min(...distances));
  });
  assert.equal(new Set(ids).size, marks[0].length);
  let hit = 0,
    total = 0;
  for (const [i, row] of Object.entries(marks)) {
    if (+i === 0) continue;
    row.forEach((q, j) => {
      if (!q) return;
      total++;
      const p = log[i][ids[j]];
      if (!p || p.predicted) return;
      const distance = ([x, y]) => Math.hypot(p.x - x, p.y - y);
      if (
        distance(q) <= 14 &&
        !row.some((other) => other && distance(other) < distance(q))
      )
        hit++;
    });
  }
  return { hit, total };
}

async function evaluate(key) {
  const wide = key === "wide";
  const ff = spawn(
    "ffmpeg",
    [
      "-loglevel",
      "error",
      "-i",
      path.join(__dirname, "clips", key + ".webm"),
      "-frames:v",
      "181",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgba",
      "-",
    ],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  const done = new Promise((resolve, reject) => {
    ff.on("error", reject);
    ff.on("close", resolve);
  });
  const frame = Buffer.alloc(w * h * 4);
  let offset = 0,
    i = 0;
  const runs = [1, 3].map((stride) => ({ stride, log: [] }));
  for await (const chunk of ff.stdout) {
    let j = 0;
    while (j < chunk.length) {
      const n = chunk.copy(frame, offset, j);
      j += n;
      offset += n;
      if (offset !== frame.length) continue;
      offset = 0;
      if (!i) {
        const boxes = Overhead.detect(frame, w, h);
        console.log(key, "opening", boxes.length);
        assert.equal(boxes.length, wide ? 22 : 21);
        for (const run of runs) {
          run.tracks = boxes.map(
            (b) =>
              new Overhead.Track(
                frame,
                w,
                h,
                b.cx,
                b.cy,
                0,
                b.h,
                b.upper,
                b.strongInk,
              ),
          );
          run.log[0] = boxes.map((b) => ({ x: b.cx, y: b.cy }));
        }
      } else
        for (const { stride, log, tracks } of runs) {
          if (i % stride) continue;
          const peers = [];
          log[i] = tracks.map((m, k) => {
            if (!m) return null;
            const p = m.step(frame, i / 30, peers);
            if (!p || p.lost) {
              tracks[k] = null;
              return null;
            }
            if (!p.predicted) peers.push(m);
            return p;
          });
        }
      i++;
    }
  }
  assert.equal(await done, 0);
  assert.equal(i, 181);
  const marks = require("./" + key + "-checks.json");
  for (const { log, stride } of runs) {
    const { hit, total } = score(log, marks);
    console.log(30 / stride, "fps", hit, "of", total, "visible player checks");
    assert.equal(total, wide ? 188 : 63);
    assert(hit / total >= 0.95);
  }
}
(async () => {
  await evaluate("aerial");
  await evaluate("wide");
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
