const assert = require("node:assert/strict");
const { games, teams, snaps } = require("./snaps.json");
const { index, evaluate } = require("./forecast.js");
const year = (p) => games[p[0]][0].slice(0, 4);
const train = snaps.filter((p) => year(p) < "2025");
const test = snaps.filter((p) => year(p) === "2025");
assert.equal(teams.length, 32);
assert.equal(games.length, 855);
assert.equal(train.length + test.length, 104292);
assert(games[train.at(-1)[0]][1] < games[test[0][0]][1]);
const predict = index(train);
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
  assert.equal(result.correct, blind ? 23925 : 25380);
  assert.equal(result.baseline, 20647);
  assert(result.correct > result.baseline);
}

const { direction, checkDirection } = require("./forecast.js");
const zones = checkDirection(test, predict, direction(train));
console.log({ zones, accuracy: zones.hits / zones.n });
assert.deepEqual(zones, { hits: 7940, n: 31695 });
