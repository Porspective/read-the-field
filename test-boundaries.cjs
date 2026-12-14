"use strict";
const assert = require("node:assert/strict"),
  Edge = require("./field-edges.js");
const { spawnSync } = require("node:child_process");
function scan(pixel) {
  const image = Buffer.alloc(384 * 216 * 4);
  for (let y = 0; y < 216; y++)
    for (let x = 0; x < 384; x++) image.set(pixel(x, y), (y * 384 + x) * 4);
  return Edge.detect(image, 384, 216);
}
const green = [51, 111, 60],
  white = [232, 239, 234],
  blue = [12, 45, 130];
assert.deepEqual(
  scan((x, y) => (y === 60 || y === 140 ? white : green)),
  [],
);
assert.deepEqual(
  scan((x, y) => (y > 180 ? [0, 0, 0] : green)),
  [],
);
assert.deepEqual(
  scan(() => white),
  [],
);
for (const pan of [0, 10, 25]) {
  const lines = scan((x, y) =>
    y < 30 + pan + x * 0.08 ? white : y >= 183 ? white : green,
  );
  assert.equal(lines.length, 2);
  const [x, y] = lines[0].edge;
  assert(Math.abs(y * 216 - 30 - pan - 0.08 * x * 384) < 2);
}
assert(
  scan((x, y) =>
    x > 180 + y * 0.2 ? green : x > 177 + y * 0.2 ? white : blue,
  ).some((l) => l.type === "goal"),
);
for (const [file, t, expected] of [
  ["sample.webm", 1.5, 148],
  ["clips/qb/la.mp4", 2.3, 14],
  ["clips/qb/ari.mp4", 2, 21],
  ["clips/qb/gb.mp4", 1.8, 9],
  ["clips/qb/mia.mp4", 1.7, null],
  ["clips/qb/sea.mp4", 2.6, 6],
]) {
  const { stdout, status } = spawnSync("ffmpeg", [
    "-loglevel",
    "error",
    "-ss",
    String(t),
    "-i",
    file,
    "-frames:v",
    "1",
    "-vf",
    "scale=384:216",
    "-pix_fmt",
    "rgba",
    "-f",
    "rawvideo",
    "-",
  ]);
  assert.equal(status, 0);
  const lines = Edge.detect(stdout, 384, 216);
  if (expected == null) assert(!lines.length);
  else if (file === "sample.webm")
    assert(
      lines.some(
        (l) => l.type === "goal" && Math.abs(l.edge[0] * 384 - expected) < 6,
      ),
    );
  else
    assert(
      lines.some(
        (l) => l.type === "side" && Math.abs(l.edge[1] * 216 - expected) < 6,
      ),
      file + " " + JSON.stringify(lines),
    );
}
console.log(
  "Field boundaries, pan, interior paint, score bar and real freeze frames passed",
);
