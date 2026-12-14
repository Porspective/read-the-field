"use strict";
// Parsing and lookup stay separate from media timing and DOM code.
const Scout = (() => {
  const ord = ["", "1st", "2nd", "3rd", "4th"];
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
  const aliases = { LAR: "LA", WSH: "WAS", WAS: "WAS", JAC: "JAX" };
  function parse(raw, teams) {
    const text = raw
      .toUpperCase()
      .replace(/[|•·]/g, " ")
      .replace(/\b15T(?=\s*&)/g, "1ST")
      .replace(/\b4(?:1|I)?H(?=\s*&)/g, "4TH")
      .replace(/\s+/g, " ")
      .trim();
    const down = text.match(
      /\b([1I234])\s*(?:ST|ND|R[DO0]|TH)?\s*(?:&|AND|AN[D0])\s*(\d{1,2}|GOAL)\b/,
    );
    const quarter = text
      .replace(down?.[0] || "", "")
      .match(/\b(?:Q\s*([1-4])|([1-4])(?:ST|ND|RD|TH|Q))\b/);
    const clock = text.match(/\b(1[0-5]|[0-9])\s*:\s*([0-5][0-9])\b/);
    const pair = text.match(/SCORES (\d{1,2}) - (\d{1,2})\b/);
    const teamScores = {};
    for (const m of text.matchAll(
      /\b([A-Z]{2,3})\s*(\d{1,2}|O)(?![\d:A-Z-])/g,
    )) {
      const t = aliases[m[1]] || m[1];
      if (teams.includes(t)) teamScores[t] = m[2] === "O" ? 0 : +m[2];
    }
    const d = down ? +(down[1] === "I" ? 1 : down[1]) : 0;
    return {
      down: d,
      yards: down ? (down[2] === "GOAL" ? "goal" : +down[2]) : 0,
      q: quarter ? +(quarter[1] || quarter[2]) : 0,
      sec: clock ? +clock[1] * 60 + +clock[2] : null,
      teamScores,
      ...(pair ? { scores: [+pair[1], +pair[2]] } : {}),
    };
  }
  function archive(db, results, roster) {
    const { snaps, teams, games } = db;
    const caches = new Map();
    const reference = snaps.filter((s) => games[s[0]][0].slice(0, 4) < "2025");
    function find(info) {
      const { down, yards, q, sec, teamScores } = info;
      if (
        !down ||
        !yards ||
        !q ||
        sec === null ||
        Object.keys(teamScores).length !== 2
      )
        return null;
      let i = -1;
      for (let j = 0; j < snaps.length; j++) {
        const s = snaps[j];
        if (
          s[4] !== down ||
          s[7] !== q ||
          s[8] > sec + 1 ||
          s[8] < sec - 6 ||
          (yards === "goal" ? s[5] !== s[6] : s[5] !== yards)
        )
          continue;
        const [a, b] = results.plays[j];
        if (teamScores[teams[s[2]]] !== a || teamScores[teams[s[3]]] !== b)
          continue;
        if (i !== -1) return null;
        i = j;
      }
      return i < 0 ? null : i;
    }
    function read(info, gun) {
      const idx = info && find(info);
      if (idx != null) {
        const row = snaps[idx],
          game = games[row[0]],
          year = game[0].slice(0, 4);
        if (year > "2023") {
          if (!caches.has(year)) {
            const past = snaps.filter((s) => games[s[0]][0].slice(0, 4) < year);
            caches.set(year, [
              Forecast.trained(Number(year) - 1),
              Forecast.direction(past),
            ]);
          }
          const [predict, direct] = caches.get(year);
          const input = row.slice(0, 11);
          input[10] = gun;
          const { p } = predict(input),
            area = direct(input, p >= 0.5);
          const label =
            teams[row[2]] +
            " vs " +
            teams[row[3]] +
            " · " +
            ord[row[4]] +
            " & " +
            row[5];
          return {
            label,
            p,
            area: area && zones[area.zone],
            basis: "Possible " + game[1] + " game log · prior seasons only",
            idx,
          };
        }
      }
      const down = info?.down,
        yards = info?.yards;
      if ((!down || !yards) && gun === -1) return null;
      if (down && yards) {
        const late =
          (info.q === 2 || info.q === 4) && info.sec != null && info.sec <= 120;
        const stat = Forecast.tendency(reference, down, yards, gun, late);
        if (!stat) return null;
        return {
          label: ord[down] + " & " + yards,
          p: stat.p,
          basis:
            "NFL tendency · " +
            stat.n.toLocaleString("en-US") +
            " similar snaps in 2023–24" +
            (stat.late ? " · Last 2 min of half" : ""),
        };
      }
      // Missing fields are marginalized. Never invent score, game state or offense.
      let n = 0,
        total = 0;
      for (const s of reference) {
        if (gun !== -1 && s[10] !== gun) continue;
        n++;
        total += s[11];
      }
      if (n < 30) return null;
      return {
        label: down ? ord[down] + " & " + yards : "Shotgun look",
        p: total / n,
        basis:
          "NFL tendency · " +
          n.toLocaleString("en-US") +
          " similar snaps in 2023–24",
      };
    }
    function outcome(idx) {
      const s = snaps[idx],
        r = results.plays[idx];
      const people = r
        .slice(2)
        .map((i) => {
          const year = games[s[0]][0].slice(0, 4);
          const entry = roster?.index[year + teams[s[2]] + "-" + i];
          return entry ? entry[0] + " #" + entry[2] : results.people[i];
        })
        .filter(Boolean);
      return {
        kind: s[11] ? "Dropback" : "Run",
        area: zones[s[12]] || "",
        detail: [
          people.join(" → "),
          [
            "Rush",
            "Sack",
            "Scramble",
            "Interception",
            "Complete",
            "Incomplete",
          ][s[14]],
          s[13] + " yd",
          s[15] ? "TD" : "",
        ]
          .filter(Boolean)
          .join(" · "),
      };
    }
    return { read, find, outcome };
  }
  return { parse, archive };
})();
if (typeof module !== "undefined") module.exports = Scout;
