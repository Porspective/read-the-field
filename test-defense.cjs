"use strict";
const assert = require("node:assert/strict");
const Coverage = require("./coverage.js");
const { clips, rules, spots } = require("./defense-data.js");
const { FilmPlays } = require("./qb-film-data.js");
const db = require("./snaps.json"),
  data = require("./coverage-index.json");
const chart = new Map(),
  teams = new Map(db.teams.map((t) => [t, new Set()]));
let dropbacks = 0,
  drills = 0;
for (const [i, s] of db.snaps.entries()) {
  const f = Coverage.lookup(data, db, i);
  if (!s[11] || Number(db.games[s[0]][0].slice(0, 4)) < 2024) {
    assert.equal(f, null);
    continue;
  }
  dropbacks++;
  if (!f) continue;
  assert(!chart.has(f.key));
  chart.set(f.key, { ...f, s });
  assert(s[14] > 0 && s[14] <= 5);
  const [, , , route, seconds, pressure] = data[f.game][f.pid];
  assert(route === null || /^[a-z /]+$/.test(route));
  assert(seconds === null || (Number.isFinite(seconds) && seconds > 0));
  assert([0, 1, null].includes(pressure));
  assert(
    f.rush === null ||
      (Number.isInteger(f.rush) && f.rush >= 0 && f.rush <= 11),
  );
  if (Coverage.eligible(f.code)) {
    drills++;
    teams.get(db.teams[s[3]]).add(f.code);
  }
}
assert.equal(dropbacks, 41581);
assert.equal(chart.size, 41517);
assert.equal(
  Object.values(data).reduce((s, g) => s + Object.keys(g).length, 0),
  chart.size,
);
assert.equal(drills, 38263);
assert.equal(teams.size, 32);
for (const t of teams.values()) assert.equal(t.size, 6);
assert.equal(clips.length, 5);
assert.deepEqual(
  new Set(clips.map((c) => c.id)),
  new Set(FilmPlays.map((p) => p.id)),
);
const earlier = {
  ari: [0, 12],
  la: [2, 22],
  mia: [0, 3],
  sea: [3, 23],
  gb: [8, 22],
};
for (const c of clips) {
  const f = chart.get(c.game + ":" + c.pid),
    s = f.s;
  assert.equal(f.code, c.code);
  assert.equal(c.rush, f.rush);
  assert.deepEqual([c.off, c.def], [db.teams[s[2]], db.teams[s[3]]]);
  const p = FilmPlays.find((p) => p.id === c.id);
  assert.equal(s[13], p.yards);
  assert(c.finish.includes(p.target));
  assert.equal(
    c.down,
    s[4] + ["", "st", "nd", "rd", "th"][s[4]] + " & " + s[5],
  );
  assert.equal(
    c.clock,
    "Q" +
      s[7] +
      " " +
      Math.floor(s[8] / 60) +
      ":" +
      String(s[8] % 60).padStart(2, "0"),
  );
  assert(c.cut > 0.25 && c.cut < 3);
  for (const stops of [c.early, c.late])
    for (const [x, y, a, b] of stops)
      assert(
        x >= 22 &&
          x <= 698 &&
          y >= 7 &&
          y <= 398 &&
          x + a >= 14 &&
          x + a <= 706 &&
          y + b >= 14 &&
          y + b <= 391,
      );
  assert.equal(c.early.length, c.late.length);
  assert.equal(new Set(c.options).size, 3);
  assert(c.options.includes(f.code));
  assert(rules[f.code].jobs[c.job]);
  assert(c.options.every(Coverage.eligible));
  const expected = {
    ari: ["deep out", 2.01, 0],
    la: ["slant", 2, 0],
    gb: ["go", 2.7, 0],
    mia: ["quick out", 2, 1],
    sea: ["slant", 4.7, 0],
  };
  assert.deepEqual(data[c.game][c.pid].slice(3), expected[c.id]);
  const { total, counts } = Coverage.history(data, c);
  assert.deepEqual([counts[f.code] || 0, total], earlier[c.id]);
}
assert.deepEqual(
  Coverage.history(
    {
      g: {
        2: ["M", 5, "NE"],
        3: ["0", 6, "LA"],
        9: ["2", 4, "LA"],
        10: ["1", 4, "LA"],
      },
    },
    { game: "g", pid: 9, def: "LA" },
  ),
  { counts: { 0: 1 }, total: 1 },
);
for (const code of Coverage.basic) {
  assert.equal(rules[code].jobs.length, 2);
  for (const job of rules[code].jobs) {
    assert.equal(job[3].length, 3);
    assert.equal(new Set(job[3].map((k) => spots[k][2])).size, 3);
    for (const k of job[3]) {
      const [x, y] = spots[k];
      assert(x > 25 && x < 695 && y > 25 && y < 380);
    }
  }
}
console.log(
  "All 5 film keys, 12 assignments, 32 teams and " +
    chart.size +
    " charted dropbacks checked. " +
    drills +
    " six-coverage practice situations.",
);
