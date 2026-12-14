// Offline audit. Does a tracker retracing its OWN steps identify a bad match?
// Only the initial clicks enter the forward tracker. Each backward check starts
// from the forward output and never feeds a correction back into it.
"use strict";
const { spawn } = require("node:child_process");
const { join } = require("node:path");
const FieldTrack = require("./field-track.js");
const PanMeter = require("./motion.js");
const films = require("./sideline-marks.cjs");
const dist = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : null);
const threshold = 18,
  fps = 30,
  interval = 15;
function pass(w, h, marks) {
  const pan = new PanMeter(w, h);
  let trackers;
  return (frame, i) => {
    const time = i / fps,
      move = pan.read(frame, time);
    if (!i) {
      trackers = marks.map(
        (p) => p && new FieldTrack(frame, w, h, p[0], p[1], time, p[2]),
      );
      return { points: marks.map((p) => p && p.slice(0, 2)), move };
    }
    const points = trackers.map((m, j) => {
      if (!m) return null;
      const p = m.step(frame, time, [], move);
      if (!p || p.lost) {
        trackers[j] = null;
        return null;
      }
      return p.predicted ? null : [p.x, p.y];
    });
    return { points, move };
  };
}
async function audit([key, w, h, paths], stride) {
  const last = (paths[0].length - 1) * interval;
  const ff = spawn(
    "ffmpeg",
    [
      "-loglevel",
      "error",
      "-i",
      join(__dirname, "clips", key + ".webm"),
      "-frames:v",
      String(last + 1),
      "-pix_fmt",
      "rgba",
      "-f",
      "rawvideo",
      "-",
    ],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  const exit = new Promise((resolve, reject) => {
    ff.on("error", reject);
    ff.on("close", resolve);
  });
  const seed = paths.map((p) => p[0]);
  const forward = pass(w, h, seed),
    rows = [];
  let frame = Buffer.alloc(w * h * 4),
    i = -1,
    used = 0,
    window = [],
    start;
  for await (const bytes of ff.stdout) {
    let ptr = 0;
    while (ptr < bytes.length) {
      const size = bytes.copy(frame, used, ptr);
      used += size;
      ptr += size;
      if (used < frame.length) continue;
      used = 0;
      i++;
      if (i % stride) continue;
      const end = forward(frame, i);
      window.push(frame);
      if (!i) start = end;
      if (i && i % interval === 0) {
        // Reverse just this half second with a fresh pan estimator and an
        // increasing synthetic clock. Test the shared endpoint before resetting.
        const reverse = pass(
          w,
          h,
          end.points.map((p, j) => p && [...p, seed[j][2]]),
        );
        let back;
        for (let k = 0; k < window.length; k++)
          back = reverse(window[window.length - 1 - k], k * stride);
        const checks = end.points.map((point, j) => {
          const mark = paths[j][i / interval];
          const error = dist(point, mark);
          const drift = dist(back.points[j], start.points[j]);
          const flag =
            drift === null ? "missing" : drift > threshold ? "review" : "agree";
          return {
            point,
            mark,
            error,
            drift,
            flag,
            hit: error !== null && error <= threshold,
          };
        });
        const row = { clip: key, frame: i, seconds: i / fps, checks };
        if (key === "ucf") {
          const [receiver, defender] = [checks[3], checks[1]];
          row.nearPair = {
            tracked: dist(receiver.point, defender.point),
            marked: dist(receiver.mark, defender.mark),
          };
        }
        rows.push(row);
        start = end;
        window = [frame];
      }
      frame = Buffer.allocUnsafe(w * h * 4);
    }
  }
  if ((await exit) !== 0 || i !== last || used !== 0)
    throw Error("Unexpected clip length for " + key);
  return rows;
}
async function run(stride) {
  const rows = [];
  for (const film of films) rows.push(...(await audit(film, stride)));
  const all = rows.flatMap((r) => r.checks);
  const summary = {};
  for (const flag of ["agree", "review", "missing"]) {
    const selected = all.filter((c) => c.flag === flag);
    summary[flag] = {
      hits: selected.filter((c) => c.hit).length,
      misses: selected.filter((c) => !c.hit).length,
    };
  }
  return { fps: fps / stride, summary, rows };
}
module.exports = run;
if (require.main === module) {
  run(process.argv.includes("--10fps") ? 3 : 1)
    .then((report) => {
      if (process.argv.includes("--json"))
        return console.log(JSON.stringify(report, null, 2));
      const fmt = (v) => (v == null ? "-" : v.toFixed(1));
      console.log(report.fps + " fps, all six tracks", report.summary);
      console.log("UCF near pair (pixels)");
      console.log(
        "seconds,tracked_gap,marked_gap,receiver_return_error,defender_return_error,receiver_check,defender_check",
      );
      for (const { seconds, nearPair, checks } of report.rows)
        if (nearPair)
          console.log(
            [
              seconds,
              ...[
                nearPair.tracked,
                nearPair.marked,
                checks[3].drift,
                checks[1].drift,
              ].map(fmt),
              checks[3].flag,
              checks[1].flag,
            ].join(","),
          );
    })
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    });
}
