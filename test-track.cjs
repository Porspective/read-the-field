// Approximate helmet centers, manually checked every fifth frame of the bundled clip.
// Used only in this offline test. The site never loads the labels.
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const PanMeter = require("./motion.js");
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
// Each run starts with only four clicks. No later labels enter the tracker.
// Compare a continuous pass with a pass missing frames around the collision.
const crossings = [
  [],
  [52, 53, 54, 56, 69],
  [46, 50, 57, 59, 63, 66, 69, 80, 99],
].map((skip) => ({
  skip,
  gaps: 0,
  recovered: false,
}));
function testCrossing(run) {
  if (i < 45 || run.skip.includes(i)) return;
  if (i === 45) run.pan = new PanMeter(w, h);
  const shift = run.pan.read(frame, i / 30);
  if (i === 134) {
    // Approximate screen displacement in this clip, not a field calibration.
    assert.equal(shift.segment, 0);
    assert(
      shift.votes >= 4 &&
        Math.abs(shift.x - 173) < 15 &&
        Math.abs(shift.y - 93) < 15,
      "Unexpected background shift " + JSON.stringify(shift),
    );
    const cut = run.pan.read(Buffer.alloc(frame.length), 4.5);
    assert(cut.segment > shift.segment);
    assert.deepEqual([cut.x, cut.y, cut.votes], [0, 0, 0]);
  }
  if (i === 45) {
    run.tracks = [
      [642, 228],
      [619, 227],
      [573, 151, true],
      [791, 168],
    ].map(([x, y, distant]) => new Track(frame, w, h, x, y, 1.5, distant));
    return;
  }
  const visible = [];
  const matches = run.tracks.map((m) => {
    const p = m.step(frame, Math.round((i / 30) * 1000) / 1000, visible);
    assert(p && !p.lost, "Unresolved overlap at " + i);
    if (!p.predicted) visible.push(m);
    else assert.equal(p.error, null);
    return p;
  });
  const defense = matches[1];
  if (i >= 55 && i <= 67 && defense.predicted) run.gaps++;
  if (i >= 65 && i <= 75 && defense.recovered) run.recovered = true;
  const checks = {
    80: [
      [466, 245],
      [485, 244],
      [415, 165],
      [870, 182],
    ],
    90: [
      [409, 252],
      [429, 254],
      [397, 166],
      [878, 187],
    ],
    120: [
      [355, 268],
      [380, 278],
      [427, 193],
      [1015, 222],
    ],
    134: [
      [416, 280],
      [431, 285],
      [470, 214],
      [1122, 249],
    ],
  };
  if (checks[i])
    checks[i].forEach(([x, y], idx) => {
      const p = matches[idx];
      assert(
        Math.hypot(p.x - x, p.y - y) < 13,
        "Player " + idx + " drift at frame " + i + " to " + [p.x, p.y],
      );
    });
}
function check() {
  for (const run of crossings) testCrossing(run);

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
  for (const run of crossings) {
    assert(
      run.gaps > 2 && run.recovered,
      "Expected estimates followed by a measured match",
    );
    console.log(
      "4 tracks, " +
        run.skip.length +
        " frames skipped, defender reacquired after overlap.",
    );
  }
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
