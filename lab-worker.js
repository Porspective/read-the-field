"use strict";
// Evaluate the exact shipped predictor. Only seasons before the requested
// year enter the rate tables, mean and choice of serialized tree ensemble.
const Bench = (() => {
  function run(db, year, F) {
    if (![2024, 2025].includes(year)) throw Error("Unknown test season");
    const years = db.games.map(([id]) => Number(id.slice(0, 4)));
    const train = db.snaps.filter((s) => years[s[0]] < year);
    const test = db.snaps.filter((s) => years[s[0]] === year);
    const predict = F.trained(year - 1),
      previous = F.index(train);
    const mean = train.reduce((sum, s) => sum + s[11], 0) / train.length;
    const rows = test.map((s) => {
      const input = s.slice(0, 11);
      const full = predict(input).p,
        old = previous(input).p;
      input[10] = -1;
      const masked = predict(input).p;
      return { s: s.slice(0, 12), p: [full, old, masked, mean] };
    });
    return { rows, train: train.length, teams: db.teams, games: db.games };
  }
  // Paired percentile bootstrap. Sample entire games with replacement to
  // preserve within-game dependence. Resample the same games for both methods.
  function interval(games) {
    let state = 9143;
    const samples = [];
    for (let i = 0; i < 2000; i++) {
      let sum = 0,
        n = 0;
      for (let j = 0; j < games.length; j++) {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        const g = games[Math.floor((state / 4294967296) * games.length)];
        sum += g.delta;
        n += g.n;
      }
      samples.push((100 * sum) / n);
    }
    samples.sort((a, b) => a - b);
    return [samples[49], samples[1949]];
  }
  function summarize(rows, down, minimum) {
    const eligible = rows.filter(({ s }) => !down || s[4] === down);
    const subset = eligible.filter(
      ({ p }) => Math.max(p[0], 1 - p[0]) >= minimum,
    );
    const stats = Array.from({ length: 4 }, () => ({ correct: 0, brier: 0 }));
    const groups = new Map(),
      bins = Array.from({ length: 5 }, () => ({ n: 0, total: 0, correct: 0 }));
    const misses = [];
    for (const row of subset) {
      const { s, p } = row;
      const hits = p.map((v, i) => {
        const hit = Number(Number(v >= 0.5) === s[11]);
        stats[i].correct += hit;
        stats[i].brier += (v - s[11]) ** 2;
        return hit;
      });
      if (!groups.has(s[0])) groups.set(s[0], { delta: 0, n: 0 });
      const g = groups.get(s[0]);
      g.delta += hits[0] - hits[1];
      g.n++;
      const confidence = Math.max(p[0], 1 - p[0]),
        bin = bins[Math.min(4, Math.floor(confidence * 10) - 5)];
      bin.n++;
      bin.total += confidence;
      bin.correct += hits[0];
      if (!hits[0]) misses.push(row);
    }
    misses.sort((a, b) => Math.abs(b.p[0] - 0.5) - Math.abs(a.p[0] - 0.5));
    return {
      stats,
      eligible: eligible.length,
      subset,
      misses,
      bins,
      games: groups.size,
      ci: groups.size >= 20 ? interval([...groups.values()]) : null,
    };
  }
  return { run, summarize };
})();
if (typeof module !== "undefined") module.exports = Bench;
else if (typeof document === "undefined") {
  importScripts("models.js", "forecast.js");
  let data;
  self.onmessage = async ({ data: year }) => {
    try {
      if (!data) {
        const r = await fetch("snaps.json");
        if (!r.ok) throw Error();
        data = await r.json();
      }
      self.postMessage(Bench.run(data, year, Forecast));
    } catch {
      self.postMessage({ error: true });
    }
  };
}
