"use strict";
const assert = require("node:assert/strict");
const Vision = require("./vision.js");
const Track = require("./field-track.js");

// Controlled capacity test. Each target has a distinct texture and moves
// independently. Only frame zero is seeded. No occlusions in this test.
const w = 720,
  h = 350;
function targets(t) {
  return Array.from({ length: 22 }, (_, i) => {
    const x = 55 + (i % 6) * 115 + Math.round(18 * Math.sin(i + t * 0.12)),
      y = 47 + Math.floor(i / 6) * 83 + Math.round(14 * Math.cos(i + t * 0.1));
    return { x, y, cx: x, cy: y, h: 52, score: 0.9 };
  });
}
function render(points) {
  const image = new Uint8ClampedArray(w * h * 4);
  points.forEach(({ x, y }, i) => {
    for (let dy = -10; dy <= 10; dy++)
      for (let dx = -10; dx <= 10; dx++) {
        const at = 4 * ((y + dy) * w + x + dx);
        const v = 130 + Math.round(75 * Math.sin(dx * 0.6 + dy * 0.2 + i));
        image.set([v, 245 - i * 5, 235 - v / 2, 255], at);
      }
  });
  return image;
}
const opening = targets(0),
  first = render(opening);
const starters = Vision.heads([
  ...opening,
  opening[0],
  { ...opening[0], x: 696, cx: 696 },
]);
assert.equal(starters.length, 22);
assert.equal(Vision.formation([...opening, opening[0]], w).n, 22);
assert.equal(Vision.formation(opening.slice(0, 7), w).gun, -1);
const tracks = starters.map((p) => new Track(first, w, h, p.cx, p.cy, 0));
let worst = 0;
for (let i = 1; i <= 30; i++) {
  const expected = targets(i),
    frame = render(expected),
    peers = [];
  tracks.forEach((m, j) => {
    const q = m.step(frame, i / 30, peers);
    assert(q && !q.predicted && !q.lost);
    worst = Math.max(
      worst,
      Math.hypot(q.x - expected[j].x, q.y - expected[j].y),
    );
    peers.push(m);
  });
}
assert(worst <= 2);
console.log("22 controlled tracks × 30 frames. Worst error in pixels", worst);

// Optional single-game development check using public NFL Big Data Bowl
// coordinates projected into an ideal side view. The team is represented
// by two distinct jersey brightnesses. Neither play outcomes nor names enter
// the alignment test. Projection skips broadcast detection entirely.
if (process.argv[2]) {
  const fs = require("node:fs"),
    path = require("node:path");
  const lines = (file) =>
    fs
      .readFileSync(path.join(process.argv[2], file), "utf8")
      .trim()
      .split(/\r?\n/)
      .slice(1);
  const labels = new Map(),
    plays = new Map();
  for (const line of lines("plays.csv")) {
    const fields = line.split(",", 10);
    if (fields[0] === "2017090700" && fields[9] !== "NA")
      labels.set(fields[1], fields[9]);
  }
  for (const line of lines("chiefs.csv")) {
    const fields = line.split(","),
      id = fields.at(-1);
    if (
      fields[6] !== "ball_snap" ||
      !labels.has(id) ||
      !["home", "away"].includes(fields.at(-4))
    )
      continue;
    if (!plays.has(id)) plays.set(id, []);
    plays
      .get(id)
      .push({
        x: 20 * Number(fields[1]),
        y: 11.6 * Number(fields[2]),
        h: 36,
        light: fields.at(-4) === "home" ? 190 : 66,
      });
  }
  const counts = {};
  for (const [id, points] of plays) {
    if (points.length !== 22) continue;
    const row = (counts[labels.get(id)] ??= { total: 0, shotgunCue: 0 });
    row.total++;
    if (Vision.formation(points, 1152).gun === 1) row.shotgunCue++;
  }
  console.table(counts);
  assert.equal(counts.SHOTGUN.total, 73);
  assert(counts.SHOTGUN.shotgunCue >= 60);
  assert(counts.SINGLEBACK.shotgunCue + counts.I_FORM.shotgunCue <= 4);
}
