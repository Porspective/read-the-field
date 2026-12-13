"use strict";
// A round is priced from the freeze frame before the player's choice exists.
// Neither a match ID nor an outcome is an input to quote().
const FilmDuel = (() => {
  const F = typeof module !== "undefined" ? require("./forecast.js") : Forecast;
  const clubs =
    "Arizona Cardinals|Atlanta Falcons|Baltimore Ravens|Buffalo Bills|Carolina Panthers|Chicago Bears|Cincinnati Bengals|Cleveland Browns|Dallas Cowboys|Denver Broncos|Detroit Lions|Green Bay Packers|Houston Texans|Indianapolis Colts|Jacksonville Jaguars|Kansas City Chiefs|Los Angeles Rams|Los Angeles Chargers|Las Vegas Raiders|Miami Dolphins|Minnesota Vikings|New England Patriots|New Orleans Saints|New York Giants|New York Jets|Philadelphia Eagles|Pittsburgh Steelers|Seattle Seahawks|San Francisco 49ers|Tampa Bay Buccaneers|Tennessee Titans|Washington Commanders".split(
      "|",
    );
  const zones = [
    "",
    "Run left",
    "Run middle",
    "Run right",
    "Short left",
    "Short middle",
    "Short right",
    "Deep left",
    "Deep middle",
    "Deep right",
  ];
  function identify(name, teams) {
    const k = name.trim().toUpperCase().replace(/\./g, "");
    const code = { LAR: "LA", WSH: "WAS", JAC: "JAX" }[k] || k;
    if (teams.includes(code)) return teams.indexOf(code);
    if (!k || k === "LOS ANGELES" || k === "NEW YORK") return -1;
    return clubs.findIndex((c) =>
      [c, c.slice(0, c.lastIndexOf(" ")), c.split(" ").at(-1)].some(
        (v) => v.toUpperCase() === k,
      ),
    );
  }
  function build(db) {
    const years = db.games.map((g) => Number(g[0].slice(0, 4)));
    const cache = new Map();
    function match(a, results) {
      if (
        !a.q ||
        a.sec == null ||
        a.o < 0 ||
        a.d < 0 ||
        a.os == null ||
        a.ds == null ||
        !results
      )
        return null;
      let found = null;
      for (let i = 0; i < db.snaps.length; i++) {
        const s = db.snaps[i],
          year = years[s[0]];
        if (
          year < 2024 ||
          (a.season && a.season !== year) ||
          s[2] !== a.o ||
          s[3] !== a.d ||
          (a.down && s[4] !== a.down) ||
          (a.goalToGo ? s[5] !== s[6] : a.y && s[5] !== a.y) ||
          s[7] !== a.q ||
          s[8] > a.sec + 1 ||
          s[8] < a.sec - 6 ||
          results.plays[i][0] !== a.os ||
          results.plays[i][1] !== a.ds
        )
          continue;
        if (found) return null;
        found = {
          index: i,
          year,
          down: s[4],
          goal: s[6],
          y: s[5],
          sec: s[8],
          date: db.games[s[0]][1],
        };
      }
      return found;
    }
    function quote(a, history = []) {
      const year = a.season === 2024 ? 2023 : 2024;
      if (!cache.has(year)) {
        const past = db.snaps.filter((s) => years[s[0]] <= year);
        cache.set(year, {
          past,
          predict: F.trained(year),
          direction: F.direction(past),
        });
      }
      const { past, predict, direction } = cache.get(year);
      const { o, d, down, y, goal, q, sec, lead, gun } = a;
      // Marginalize missing inputs over real pre-snap situations. Never default to a tied game or the 50.
      const complete = [down, y, goal, q, sec, lead].every((v) => v != null);
      const similar = past.filter(
        (s) =>
          (!down || s[4] === down) &&
          (!y || F.band(s[5]) === F.band(y)) &&
          (gun < 0 || s[10] === gun) &&
          (!goal || s[6] <= 20 === goal <= 20) &&
          (!a.goalToGo || s[5] === s[6]),
      );
      const pool = similar.length ? similar : past;
      let total = 0,
        base = 0,
        n = complete ? 1 : Math.min(384, pool.length);
      for (let j = 0; j < n; j++) {
        const r = pool[Math.floor(((j + 0.5) * pool.length) / n)];
        const spot = goal ?? Math.max(y || 1, r[6]);
        const dist = a.goalToGo ? spot : Math.min(y ?? r[5], spot);
        const x = predict([
          0,
          0,
          o,
          d,
          down ?? r[4],
          dist,
          spot,
          q ?? r[7],
          sec ?? r[8],
          lead ?? r[9],
          gun,
        ]);
        total += x.p;
        base += x.base;
      }
      const initial = total / n;
      const seen = history.filter(
        (h) =>
          h.offense === a.offense &&
          (h.clip < a.clip ||
            ((h.clip ?? 0) === (a.clip ?? 0) && h.time < a.time)) &&
          (down == null || h.down === down),
      );
      const p =
        (initial * 10 + seen.reduce((s, h) => s + h.actual, 0)) /
        (10 + seen.length);
      const area =
        down && y && goal
          ? direction([0, 0, o, d, down, y, goal, q, sec, lead, gun], p >= 0.5)
          : null;
      return Object.freeze({
        p,
        call: Number(p >= 0.5),
        year,
        initial,
        league: base / n,
        complete,
        count: seen.length,
        area: area ? zones[area.zone] : null,
        areaRate: area?.p,
      });
    }
    return { match, quote };
  }
  return { clubs, identify, build };
})();
if (typeof module !== "undefined") module.exports = FilmDuel;
