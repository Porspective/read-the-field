"use strict";
const assert = require("node:assert/strict");
const { Session, forecast } = require("./game.js");
// Three hours of synthetic telemetry with 144 distinct plays. The timestamps
// exercise session bookkeeping, not the accuracy of the vision model.
function frame(t, motion, idx, pan = 0) {
  return {
    t,
    sky: false,
    gun: -1,
    read: { idx, team: "A", p: 0.45, down: 2 },
    points: Array.from({ length: 22 }, (_, id) => ({
      id,
      x: 200 + id * 20 + motion * (id % 2 ? 1 : -1) + pan,
      y: 200 + id * 10,
    })),
  };
}
const game = new Session(),
  lookup = (i) => ({ kind: i % 3 ? "Dropback" : "Run", detail: "test" });
for (let k = 0; k < 144; k++) {
  const start = k * 75;
  for (let n = 0; n < 375; n++) {
    const t = start + n * 0.2;
    const f = frame(t, n < 10 ? 0 : Math.min(n - 9, 26) * 12, k, n * 9);
    if (n >= 10) f.read.p = 0.99;
    if (n >= 60) f.points = [];
    game.sample(f, lookup);
    if (n === 20) {
      assert(game.active);
      assert(game.active.asOf < start + 2);
      assert.equal(game.active.idx, k);
      assert(game.active.p < 0.8);
    }
  }
  assert.equal(game.rows.length, k + 1);
}
assert(game.rows[0].p === 0.45);
assert(game.rows.at(-1).prior === 143);
assert(game.rows.at(-1).p > game.rows[0].p);
assert.equal(forecast(frame(0, 0, 0), game.rows).prior, 0);
const replay = new Session(game.rows.slice());
for (let i = 0; i < 25; i++)
  replay.sample(frame(10801 + i * 0.2, i < 10 ? 0 : (i - 9) * 13, 12), lookup);
replay.close(10806, "Camera cut", lookup);
assert.equal(replay.duplicates, 1);
assert.equal(replay.rows.length, 144);
// No repeated pixels, new IDs every sample, a camera pan, or an isolated
// moving player can substitute for a stable group followed by a burst.
for (const kind of ["pan", "one", "new", "blank"]) {
  const s = new Session();
  for (let i = 0; i < 50; i++) {
    const f = frame(i * 0.2, 0, 4, i * 10);
    if (kind === "one") f.points[0].x += 100 * i;
    if (kind === "new") for (const p of f.points) p.id += i * 30;
    if (kind === "blank") f.points = [];
    s.sample(f, lookup);
  }
  assert(!s.active);
  assert(!s.rows.length);
}
console.log(
  "144 synthetic plays, pre-snap forecasts, replay, cuts and negative controls passed.",
);
