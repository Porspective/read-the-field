// Approximate helmet centers, manually checked every fifth frame of the bundled clip.
// Used only in this offline test. The site never loads the labels.
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const Track = require("./tracker.js");
const labels = [
  [682, 215],
  [670, 215],
  [657, 225],
  [642, 228],
  [628, 226],
  [607, 230],
  [586, 235],
  [557, 240],
  [529, 245],
  [498, 245],
  [466, 245],
  [438, 247],
  [409, 252],
  [375, 255],
  [351, 264],
  [337, 262],
  [334, 263],
  [345, 268],
  [355, 268],
  [374, 271],
  [396, 276],
];
const w = 1152,
  h = 450,
  frame = Buffer.alloc(w * h * 4);
let pos = 0,
  i = 0;
const runs = [1, 2, 3].map((stride) => ({ stride, worst: 0, checks: 0 }));
function check() {
  if (i < 30) return;
  for (const run of runs) {
    if (i === 30) {
      run.model = new Track(frame, w, h, ...labels[0], 1);
      continue;
    }
    if ((i - 30) % run.stride) continue;
    const p = run.model.step(frame, i / 30);
    assert(p && !p.lost, "Lost at frame " + i);
    const label = labels[(i - 30) / 5];
    if (!label) continue;
    const distance = Math.hypot(p.x - label[0], p.y - label[1]);
    run.worst = Math.max(run.worst, distance);
    run.checks++;
    assert(distance <= 12, "Drift at frame " + i);
  }
}
const ff = spawn(
  "ffmpeg",
  [
    "-loglevel",
    "error",
    "-i",
    "sample.webm",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "rgba",
    "-",
  ],
  { cwd: __dirname, stdio: ["ignore", "pipe", "inherit"] },
);
ff.stdout.on("data", (chunk) => {
  let start = 0;
  while (start < chunk.length) {
    const size = Math.min(chunk.length - start, frame.length - pos);
    chunk.copy(frame, pos, start, start + size);
    start += size;
    pos += size;
    if (pos === frame.length) {
      check();
      pos = 0;
      i++;
    }
  }
});
ff.on("close", (code) => {
  assert.equal(code, 0);
  assert.equal(pos, 0);
  assert.equal(i, 135);
  for (const { stride, checks, worst, model } of runs) {
    assert.equal(checks, Math.floor(20 / stride));
    assert.equal(model.step(frame, model.time), null);
    assert(model.step(frame, model.time + 1).lost);
    console.log(
      30 / stride +
        " fps, " +
        checks +
        " checks, maximum distance " +
        worst.toFixed(1) +
        " px",
    );
  }
});
