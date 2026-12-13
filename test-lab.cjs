"use strict";
const assert = require("node:assert/strict");
const F = require("./forecast.js"),
  B = require("./lab-worker.js"),
  db = require("./snaps.json");
for (const year of [2024, 2025]) {
  const data = B.run(db, year, F);
  const years = db.games.map(([id]) => Number(id.slice(0, 4)));
  assert(data.rows.every(({ s }) => years[s[0]] === year));
  const target = db.snaps.filter((s) => years[s[0]] === year);
  assert.equal(data.rows.length, target.length);
  const all = B.summarize(data.rows, 0, 0.5);
  const counts = all.stats.map((x) => x.correct);
  assert.deepEqual(
    counts,
    year === 2025 ? [25509, 25380, 24243, 20647] : [25532, 25418, 24663, 20934],
  );
  assert.equal(all.games, 285);
  assert.equal(all.misses.length, target.length - counts[0]);
  assert.equal(
    all.bins.reduce((n, b) => n + b.correct, 0),
    counts[0],
  );
  assert.equal(
    all.bins.reduce((n, b) => n + b.n, 0),
    target.length,
  );
  assert.deepEqual(B.summarize(data.rows, 0, 0.5).ci, all.ci);
  assert(all.ci[0] > 0 && all.ci[1] < 1);
  assert.equal(data.train, db.snaps.filter((s) => years[s[0]] < year).length);
  // Flip outcomes and erase post-snap fields in the test year, discard future years.
  const copy = {
    ...db,
    snaps: db.snaps
      .filter((s) => years[s[0]] <= year)
      .map((s) => (years[s[0]] === year ? [...s.slice(0, 11), 1 - s[11]] : s)),
  };
  const alternate = B.run(copy, year, F);
  for (const [i, { p }] of data.rows.entries())
    assert.deepEqual(p, alternate.rows[i].p);
  const high = B.summarize(data.rows, 0, 0.8);
  if (year === 2025) {
    assert.equal(high.subset.length, 12626);
    assert.equal(high.stats[0].correct, 11424);
  }
  const filtered = B.summarize(data.rows, 3, 0.9);
  assert(
    filtered.subset.length > 0 &&
      filtered.subset.every(
        ({ s, p }) => s[4] === 3 && Math.max(p[0], 1 - p[0]) >= 0.9,
      ),
  );
  console.log(year, counts, all.ci);
}
assert.throws(() => B.run(db, 2026, F));
