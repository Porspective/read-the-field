"use strict";
// Rows are documented in README. Only indexes 2–10 enter the forecast.
// Duplicate each observation into an alignment-blind table for use before the QB lines up.
const Forecast = (() => {
  const band = (y) => (y === 1 ? 0 : y <= 3 ? 1 : y <= 6 ? 2 : y <= 10 ? 3 : 4);
  const bands = ["1", "2–3", "4–6", "7–10", "11+"];
  const models =
    typeof module !== "undefined" ? require("./models.js") : FilmTrees;
  function trained(lastYear) {
    const [bias, trees, offense, defense] = models[lastYear];
    return (s) => {
      const [, , o, d, down, y, goal, q, sec, lead, g] = s;
      const features = [
        down,
        y,
        goal,
        q,
        sec,
        lead + 100,
        g + 1,
        Number(y === goal),
        (q % 2) * 900 + sec,
        (4 - q) * 900 + sec,
        Math.abs(lead),
      ];
      let score = bias;
      for (let node of trees) {
        while (typeof node !== "number")
          node = node[features[node[0]] <= node[1] ? 2 : 3];
        score += node;
      }
      const base = 1 / (1 + Math.exp(-score));
      const scale = 4 * base * (1 - base);
      const attack = o === -1 ? 0 : offense[(g + 1) * 32 + o] * scale;
      const defend = d === -1 ? 0 : defense[(g + 1) * 32 + d] * scale;
      return {
        base,
        p: Math.max(0.005, Math.min(0.995, base + attack + defend)),
        attack,
        defense: defend,
      };
    };
  }
  // Partial context only. No fabricated possession, score, clock, or QB alignment.
  function tendency(snaps, down, yards, gun, lateHalf = false) {
    if (
      !Number.isInteger(down) ||
      down < 1 ||
      down > 4 ||
      !(
        yards === "goal" ||
        (Number.isInteger(yards) && yards >= 1 && yards <= 99)
      )
    )
      return null;
    let count = 0,
      drops = 0,
      late = 0,
      passes = 0;
    for (const s of snaps) {
      if (
        s[4] !== down ||
        (yards === "goal" ? s[5] !== s[6] : band(yards) !== band(s[5])) ||
        (gun !== -1 && gun !== s[10])
      )
        continue;
      count++;
      drops += s[11];
      if (lateHalf && s[7] % 2 === 0 && s[8] <= 120) {
        late++;
        passes += s[11];
      }
    }
    if (count < 30) return null;
    return late >= 60
      ? { p: passes / late, n: late, late: true }
      : { p: drops / count, n: count, late: false };
  }
  function keys(s, gun) {
    const [, , , , d, y, goal, q, sec, lead] = s;
    const phase =
      q === 4 && sec <= 300
        ? lead > 0
          ? 1
          : lead < 0
            ? 2
            : 3
        : q === 2 && sec <= 120
          ? 4
          : q >= 3 && lead >= 9
            ? 5
            : q >= 3 && lead <= -9
              ? 6
              : 0;
    const zone = goal <= 5 ? 0 : goal <= 20 ? 1 : goal >= 90 ? 2 : 3;
    const k = (gun + 1) * 100 + d * 10 + band(y);
    return [k, k * 10 + phase, (k * 10 + phase) * 10 + zone];
  }
  function index(rows) {
    const levels = [new Map(), new Map(), new Map()],
      off = new Map(),
      def = new Map();
    function add(map, id, x) {
      if (!map.has(id)) map.set(id, [0, 0]);
      const a = map.get(id);
      a[0] += x;
      a[1]++;
    }
    function league(s, gun) {
      const path = keys(s, gun);
      let p = 0.5;
      for (let i = 0; i < 3; i++) {
        const [total, n] = levels[i].get(path[i]) || [0, 0],
          prior = [4, 30, 55][i];
        p = (total + prior * p) / (n + prior);
      }
      return p;
    }
    for (const s of rows)
      for (const g of [-1, s[10]]) {
        keys(s, g).forEach((k, i) => add(levels[i], k, s[11]));
      }
    for (const s of rows)
      for (const g of [-1, s[10]]) {
        const diff = s[11] - league(s, g);
        add(off, 100 * g + s[2], diff);
        add(def, 100 * g + s[3], diff);
      }
    function predict(s) {
      const g = s[10],
        base = league(s, g);
      function residual(map, key, prior) {
        const [t, n] = map.get(key) || [0, 0];
        return t / (n + prior);
      }
      const attack = residual(off, 100 * g + s[2], 300);
      const defense = s[3] === -1 ? 0 : residual(def, 100 * g + s[3], 900);
      // Compress team effects toward zero as the situation becomes one-sided.
      const delta = 4 * base * (1 - base);
      const p = Math.max(
        0.005,
        Math.min(0.995, base + (attack + defense) * delta),
      );
      return { p, base, attack: attack * delta, defense: defense * delta };
    }
    return predict;
  }
  // Conditional on the predicted call and a recorded direction. Pool sparse
  // team samples with the same league down, distance, alignment and red zone.
  function direction(rows) {
    const pool = new Map();
    const key = (r, g, o) =>
      (((r[4] * 10 + band(r[5])) * 3 + (g + 1)) * 2 + (r[6] <= 20)) * 100 + o;
    for (const r of rows) {
      if (!r[12]) continue;
      for (const g of [-1, r[10]])
        for (const o of [r[2], 99]) {
          const id = key(r, g, o);
          if (!pool.has(id)) pool.set(id, Array(10).fill(0));
          pool.get(id)[r[12]]++;
        }
    }
    return (s, drop) => {
      const team = pool.get(key(s, s[10], s[2])) || [],
        league = pool.get(key(s, s[10], 99)) || [];
      const zones = drop ? [4, 5, 6, 7, 8, 9] : [1, 2, 3];
      const count = (a) => zones.reduce((n, z) => n + (a[z] || 0), 0);
      const n = count(team),
        total = count(league);
      if (!total) return null;
      const rates = zones.map(
        (z) => ((team[z] || 0) + (40 * league[z]) / total) / (n + 40),
      );
      const p = Math.max(...rates);
      return { zone: zones[rates.indexOf(p)], p, n, total };
    };
  }
  function checkDirection(test, predict, where) {
    let n = 0,
      hits = 0;
    for (const r of test) {
      if (!r[12]) continue;
      const input = r.slice(0, 11),
        guess = where(input, predict(input).p >= 0.5);
      n++;
      hits += Number(guess?.zone === r[12]);
    }
    return { hits, n };
  }
  function evaluate(test, predict, blind = false) {
    let correct = 0,
      baseline = 0,
      brier = 0;
    for (const s of test) {
      const input = s.slice(0, 11);
      if (blind) input[10] = -1;
      const { p } = predict(input);
      correct += Number(p >= 0.5 === !!s[11]);
      baseline += s[11];
      brier += (p - s[11]) ** 2;
    }
    return { n: test.length, correct, baseline, brier: brier / test.length };
  }
  return {
    trained,
    tendency,
    index,
    band,
    bands,
    evaluate,
    direction,
    checkDirection,
  };
})();
if (typeof module !== "undefined") module.exports = Forecast;
