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
