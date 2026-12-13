"use strict";
const assert = require("node:assert/strict"),
  db = require("./snaps.json"),
  results = require("./results.json");
const duel = require("./duel-model.js"),
  engine = duel.build(db);
const forecast = require("./forecast.js");
const identify = (name) => duel.identify(name, db.teams);
assert.equal(identify("Rams"), 16);
assert.equal(identify("los angeles"), -1);
assert.equal(identify("Washington Commanders"), 31);
assert.equal(identify("Ardmore"), -1);
assert.equal(identify("Buffalo"), 3);
const a = {
  o: 25,
  d: 14,
  q: 2,
  sec: 860,
  os: 7,
  ds: 0,
  lead: 7,
  down: 3,
  y: 6,
  gun: 1,
  offense: "PHI",
  time: 6,
  clip: 1,
};
const match = engine.match(a, results);
assert.equal(db.snaps[match.index][1], 936);
assert.equal(match.year, 2024);
assert.equal(engine.match({ ...a, ds: null }, results), null);
assert.equal(engine.match({ ...a, season: 2025 }, results), null);
assert.equal(engine.match({ ...a, sec: 900 }, results), null);
const snow = engine.match(
  { ...a, down: null, y: null, d: 16, q: 4, sec: 287, os: 22, ds: 15 },
  results,
);
assert.equal(db.snaps[snow.index][1], 3642);
assert.equal(snow.year, 2024);
const input = { ...a, goal: match.goal, season: match.year };
const x = engine.quote(input);
assert.equal(x.year, 2023);
assert.equal(
  x.p,
  forecast.trained(2023)([0, 0, 25, 14, 3, 6, 44, 2, 860, 7, 1]).p,
);
assert.deepEqual(engine.quote({ ...input, pick: 1, actual: 0, match }), x);
assert.notEqual(engine.quote({ ...input, gun: 0 }).p, x.p);
assert.notEqual(engine.quote({ ...input, o: 3 }).p, x.p);
assert.notEqual(engine.quote({ ...input, d: 3 }).p, x.p);
const row = { offense: "PHI", time: 1, down: 3, actual: 1, clip: 1 };
for (const diff of [{ offense: "CHI" }, { time: 10 }, { down: 4 }, { clip: 2 }])
  assert.deepEqual(engine.quote(input, [{ ...row, ...diff }]), x);
assert(engine.quote(input, [row]).p > x.p);
assert(engine.quote(input, [{ ...row, time: 11, clip: 0, actual: 0 }]).p < x.p);
const partial = engine.quote({ o: -1, d: -1, gun: -1 });
assert(partial.p > 0 && partial.p < 1 && !partial.complete);
console.log(
  "Match checks, pre-snap isolation, team adjustments, blind reads and history passed.",
);
