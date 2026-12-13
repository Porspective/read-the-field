const assert = require("node:assert/strict"),
  { deck, read } = require("./redzone.js"),
  { rows, teams } = require("./redzone.json"),
  db = require("./snaps.json"),
  { plays, people } = require("./results.json");
assert.equal(rows.length, 5349);
assert.deepEqual(teams, db.teams);
let j = 0;
db.snaps.forEach((s, i) => {
  if (db.games[s[0]][0].startsWith("2025_") && s[6] <= 20) {
    const [o, d, a, b] = plays[i],
      row = rows[j++];
    assert.deepEqual(row, [
      ...s,
      db.games[s[0]][1],
      o,
      d,
      people[a],
      people[b],
    ]);
    assert.deepEqual(read(row), read(s.slice(0, 11)));
  }
});
assert.equal(j, rows.length);
for (const seed of [
  1,
  2,
  32,
  4294967295,
  ...Array.from({ length: 120 }, (_, i) => i * 23711 + 5),
]) {
  const snaps = deck(rows, seed);
  assert.equal(new Set(snaps.map((s) => s[2])).size, 5);
  assert.equal(new Set(snaps.map((s) => s[0])).size, 5);
  assert.deepEqual(deck(rows, seed), snaps);
}
const first = deck(rows, 1)[0];
assert.equal(teams[first[2]], "BAL");
assert.equal(first[6], 1);
assert.equal(first[8], 12);
console.log(
  "5,349 real red zone plays, no post-snap inputs and 124 reproducible sets passed.",
);
