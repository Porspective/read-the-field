"use strict";
const RedZone = (() => {
  const model = (
    typeof module !== "undefined" ? require("./forecast.js") : Forecast
  ).trained(2024);
  function deck(rows, seed) {
    // Sample by pre-snap situation only, with different offenses in each set.
    let state = seed >>> 0;
    function random() {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    }
    const selected = [];
    for (const test of [
      (s) => s[4] === 4 && s[5] === 1,
      (s) => s[4] === 1 && s[6] >= 10,
      (s) => s[4] === 2 && s[6] <= 8,
      (s) => s[4] === 3 && s[5] >= 3,
      (s) => s[7] === 4 && s[8] <= 180 && Math.abs(s[9]) <= 8,
    ]) {
      const pool = rows.filter(
        (s) => test(s) && !selected.some((t) => t[2] === s[2] || t[0] === s[0]),
      );
      selected.push(pool[Math.floor(random() * pool.length)]);
    }
    return selected;
  }
  function read(s) {
    const before = s.slice(0, 11),
      p = model(before).p;
    before[10] = -1;
    return { p, masked: model(before).p, call: Number(p >= 0.5) };
  }
  return { deck, read };
})();
if (typeof module !== "undefined") module.exports = RedZone;
