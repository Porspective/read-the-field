const assert = require("node:assert/strict");
const { games, teams, snaps } = require("./snaps.json");
const { trained, index, evaluate, tendency } = require("./forecast.js");
const year = (p) => games[p[0]][0].slice(0, 4);
const train = snaps.filter((p) => year(p) < "2025");
const test = snaps.filter((p) => year(p) === "2025");
assert.equal(teams.length, 32);
assert.equal(games.length, 855);
assert.equal(train.length + test.length, 104292);
assert(games[train.at(-1)[0]][1] < games[test[0][0]][1]);
const predict = trained(2024),
  legacy = index(train);
for (const s of test) {
  assert.deepEqual(predict(s.slice(0, 11)), predict(s));
  assert(s[2] !== s[3] && s[4] >= 1 && s[4] <= 4);
  assert(s[12] === 0 || s[12] > 3 === !!s[11]);
}
for (const blind of [false, true]) {
  const result = evaluate(test, predict, blind);
  console.log({
    blind,
    train: train.length,
    ...result,
    accuracy: result.correct / test.length,
  });
  assert.equal(result.n, 34273);
  const previous = evaluate(test, legacy, blind);
  assert.equal(result.correct, blind ? 24243 : 25509);
  assert(result.correct > previous.correct && result.brier < previous.brier);
  assert.equal(result.baseline, 20647);
  assert(result.correct > result.baseline);
}

const { direction, checkDirection } = require("./forecast.js");
const zones = checkDirection(test, predict, direction(train));
console.log({ zones, accuracy: zones.hits / zones.n });
assert.deepEqual(zones, { hits: 7998, n: 31695 });

const earlier = snaps.filter((s) => year(s) === "2023"),
  next = snaps.filter((s) => year(s) === "2024");
for (const blind of [true, false]) {
  const before = evaluate(next, index(earlier), blind),
    after = evaluate(next, trained(2023), blind);
  assert(after.correct > before.correct && after.brier < before.brier);
}
assert.equal(tendency(train, 0, 10, -1), null);
assert.equal(tendency(train, 2, 0, -1), null);
const late = tendency(train, 1, 10, -1, true);
assert(late.late && late.n > 60);
assert(tendency(train, 3, 10, 1).p > tendency(train, 3, 1, 0).p);
