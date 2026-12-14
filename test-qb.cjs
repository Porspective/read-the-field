"use strict";
const assert = require("node:assert/strict"),
  Q = require("./qb-model.js"),
  plays = require("./qb-plays.json");
const first = plays.filter((p) => p.q < 3),
  second = plays.filter((p) => p.q > 2);
assert.equal(first.length, 34);
assert.equal(second.length, 33);
assert.equal(new Set(plays.map((p) => p.id)).size, 67);
assert.throws(() => Q.train(plays));
const model = Q.train(first);
let hits = 0;
for (const p of second) {
  const { choice, probs } = model(p);
  assert.equal(p.options.length, 5);
  assert.equal(p.defenders.length, 11);
  assert.equal(p.line.length, 5);
  assert.equal(p.options[p.answer].path.length, 6);
  assert(Math.abs(probs.reduce((x, y) => x + y) - 1) < 1e-8);
  assert.deepEqual(
    model({ options: p.options, defenders: p.defenders }),
    model({
      ...p,
      answer: 4 - p.answer,
      complete: !p.complete,
      yards: -100,
      description: "",
    }),
  );
  assert.equal(
    model({ options: [...p.options].reverse(), defenders: p.defenders }).choice,
    4 - choice,
  );
  hits += +(choice === p.answer);
}
assert.equal(hits, 11);
console.log(
  "First half fit, second half scoring, option ordering and hidden labels passed.",
);
const I = require("./recognition.js"),
  R = require("./identities.json"),
  db = require("./snaps.json"),
  results = require("./results.json");
assert.equal(Object.keys(R.clubs).length, 64);
assert.deepEqual(I.participants({ index: 35479, year: 2024 }, db, results, R), [
  "Passer Jalen Hurts #1",
  "Target A.J. Brown #11",
]);
assert.deepEqual(
  I.resolve({ q: 1, sec: 595, scores: [0, 0], down: 4, yards: 3 }, db, results),
  { BUF: 0, MIA: 0 },
);
assert.equal(
  I.resolve({ q: 2, sec: 25, scores: [7, 3], down: 2, yards: 10 }, db, results),
  null,
);
assert.equal(
  I.resolve({ q: 2, sec: 25, scores: [7, 3], down: 2 }, db, results),
  null,
);
const demo = {};
assert(!I.vote(demo, "10", 1));
assert(!I.vote(demo, "11", 1.25));
assert(!I.vote(demo, "10", 1.51));
assert(!I.vote(demo, "10", 2));
assert(!I.vote(demo, "10", 2.04));
assert(I.vote(demo, "10", 2.32));
const gap = {};
assert(!I.vote(gap, "7", 1.3));
assert(!I.vote(gap, "7", 1.6));
assert(!I.vote(gap, "7", 4));
assert.equal(demo.number, "10");
assert(
  I.candidates(R, 2024, ["BUF", "LA"], 10).some((n) => n.includes("Shakir")),
);
console.log("Roster joins, duplicate score rejection and number votes passed.");
