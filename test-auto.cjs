"use strict";
const assert = require("node:assert/strict");
global.Forecast = require("./forecast.js");
const Scout = require("./scout.js");
const db = require("./snaps.json"),
  results = require("./results.json");
assert.equal(results.plays.length, db.snaps.length);
const model = Scout.archive(db, results);
const parse = (s) => Scout.parse(s, db.teams);
const info = parse("KC 0   BUF 7    1st   7:13   3RD & 7");
assert.deepEqual(parse("KCO BUF7 1ST 7:13 3RD & 7"), info);
const guess = model.read(info, -1);
assert.equal(db.games[db.snaps[guess.idx][0]][0], "2025_09_KC_BUF");
assert.equal(
  model.outcome(guess.idx).detail,
  "P.Mahomes → R.Rice · Incomplete · 0 yd",
);
const original = guess.p;
db.snaps[guess.idx][11] = 0;
assert.equal(model.read(info, -1).p, original);
db.snaps[guess.idx][11] = 1;
assert.equal(model.find(parse("KC 0 BUF 7 Q1 7:13 2ND & 7")), null);
assert.equal(model.find(parse("KC 0 BUF 7 3RD & 7")), null);
assert.equal(model.read(parse("3RD & 7"), -1).idx, undefined);
assert.equal(model.read(parse("no readable graphic"), -1), null);
assert.equal(parse("2nd & Goal").yards, "goal");
console.log(guess, model.read(null, 1));
// Text recovered from score graphics. These cases check parsing and lookup,
// independently of image quality or the timing of the live feed.
for (const [raw, game, play, area] of [
  ["JAX 0 PHI 7 Q2 14:20 3r0 & 6", "2024_09_JAX_PHI", 936, "Short left"],
  ["KC 21 BUF 23 Q4 2:27 4&2", "2024_11_KC_BUF", 4224, ""],
  ["LAR 15 PHI 22 Q4 4:47 1st & 10", "2024_20_LA_PHI", 3642, "Run left"],
  ["PHI 14 BAL 12 Q4 8:08 1st & 10", "2024_13_PHI_BAL", 3628, "Run right"],
]) {
  const i = model.find(parse(raw));
  assert.notEqual(i, null);
  const s = db.snaps[i];
  assert.equal(db.games[s[0]][0], game);
  assert.equal(s[1], play);
  assert.equal(model.outcome(i).area, area);
}
assert.equal(model.find(parse("JAX 2-6 PHI 7 Q2 14:20 3ro & 6")), null);
assert.equal(parse("JAX 2-6 PHI 5-2").teamScores.JAX, undefined);
assert.equal(model.find(parse("KC 21 BUF 23 Q4 2:27 4th & 12")), null);
const Vision = require("./vision.js");
const w = 800,
  h = 450;
const img = new Uint8ClampedArray(w * h * 4);
function fill(x, y, width, height, color) {
  for (let j = y; j < y + height; j++)
    for (let i = x; i < x + width; i++)
      img.set([...color, 255], (j * w + i) * 4);
}
assert.equal(Vision.terrain(img, w, h), null);
for (const [rgb, snow] of [
  [[65, 122, 55], false],
  [[198, 210, 228], true],
]) {
  fill(0, 0, w, h, [31, 30, 31]);
  fill(0, 80, w, 335, rgb);
  fill(375, 140, 50, 195, [82, 31, 67]);
  const field = Vision.terrain(img, w, h);
  assert.equal(field.snow, snow);
  const solo = { x: 400, y: 239, w: 51, h: 200, score: 0.88 };
  const staff = { ...solo, x: 202, y: 50, h: 80 };
  const group = Vision.onField([solo, staff], img, w, h, field);
  assert.equal(group.length, 1);
  assert.equal(group[0].x, 400);
  assert.equal(group[0].close, true);
  assert.equal(Vision.alignment(group), null);
  assert.equal(
    Vision.onField([{ ...solo, score: 0.23 }], img, w, h, field).length,
    0,
  );
}
console.log(
  "Broadcast text, archive matches, turf, snow, zoom and sideline tests passed.",
);

for (const down of ["4H", "41H", "4TH"]) {
  assert.equal(
    model.find(parse("KC 21 BUF 23 Q4 2:27 " + down + " & 2")),
    model.find(parse("KC 21 BUF 23 Q4 2:27 4&2")),
  );
}

assert.deepEqual(parse("15t&10"), parse("1st & 10"));
