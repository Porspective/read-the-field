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
function score(log, marks, first = 1) {
  const ids = marks[0].map(([x, y]) => {
    const distances = log[0].map((p) => Math.hypot(p.x - x, p.y - y));
    assert(Math.min(...distances) < 10);
    return distances.indexOf(Math.min(...distances));
  });
  assert.equal(new Set(ids).size, marks[0].length);
  let hit = 0,
    total = 0;
  for (const [i, row] of Object.entries(marks)) {
    if (+i < first) continue;
    row.forEach((q, j) => {
      if (!q) return;
      total++;
      const p = log[i]?.[ids[j]];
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
  const runs = [
    { stride: 1 },
    { stride: 3 },
    { stride: 1, rev: true },
    { stride: 1, gap: true },
    { stride: 1, gap: true, rev: true },
  ].map((run) => ({ ...run, log: [] }));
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
        const { cx, cy, h: size, upper, strongInk } = boxes[0];
        const copy = () => {
          const m = new Overhead.Track(
            frame,
            w,
            h,
            cx,
            cy,
            0,
            size,
            upper,
            strongInk,
          );
          for (let n = 1; n <= 8; n++) m.step(frame, n / 30);
          return m;
        };
        // Two equally good candidates must abstain. A blank must not seed
        // a return. After expiry a fresh detection cannot inherit the ID.
        const pair = [copy(), copy()];
        assert.equal(Overhead.follow(pair, frame, 0.75).size, 0);
        const target = copy();
        const last = target.time;
        assert.equal(
          Overhead.follow([target], Buffer.alloc(frame.length), 0.75).size,
          0,
        );
        assert.equal(target.time, last);
        assert(Overhead.follow([target], frame, 1.2).get(target).lost);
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
        for (const { stride, log, tracks, rev, gap } of runs) {
          if (i % stride) continue;
          if (gap && i >= 64 && i < 80) continue;
          const results = Overhead.follow(
            rev ? [...tracks].reverse() : tracks,
            frame,
            i / 30,
          );
          log[i] = tracks.map((m, k) => {
            if (!m) return null;
            const p = results.get(m);
            if (!p) return null;
            if (p.lost) {
              tracks[k] = null;
              return null;
            }

            return p;
          });
        }
      i++;
    }
  }
  assert.equal(await done, 0);
  assert.equal(i, 181);
  const marks = require("./" + key + "-checks.json");
  // Reversing iteration must preserve every coordinate, including after a stall.
  assert.deepEqual(runs[0].log, runs[2].log);
  assert.deepEqual(runs[3].log, runs[4].log);
  for (const { log, stride, gap, rev } of runs) {
    if (rev) continue;
    const { hit, total } = score(log, marks, gap ? 80 : 1);
    console.log(
      30 / stride,
      "fps",
      gap ? "after 16 skipped frames" : "continuous",
      hit,
      "of",
      total,
    );
    assert.equal(total, gap ? (wide ? 144 : 63) : wide ? 188 : 63);
    const floor = gap
      ? wide
        ? 103
        : 58
      : stride === 1
        ? wide
          ? 184
          : 62
        : wide
          ? 183
          : 61;
    assert(hit >= floor);
    if (!gap) continue;
    assert(log[80].filter(Boolean).every((p) => p.recovered && p.segmentStart));
    if (wide) {
      // The two players in the left-side matchup must remain distinct.
      for (const i of [90, 105, 120, 135, 150])
        for (const j of [1, 18]) {
          const p = log[i][j],
            [x, y] = marks[i][j];
          assert(p && !p.predicted && Math.hypot(p.x - x, p.y - y) <= 14);
        }
    }
  }
}
(async () => {
  await evaluate("aerial");
  await evaluate("wide");
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
