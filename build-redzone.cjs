// Compact season subset keeps the challenge independent of the film engine.
const fs = require("node:fs"),
  path = require("node:path");
const { snaps, teams, games } = require("./snaps.json"),
  { people, plays } = require("./results.json");
const rows = [];
for (const [i, s] of snaps.entries()) {
  if (!games[s[0]][0].startsWith("2025_") || s[6] > 20) continue;
  const [o, d, a, b] = plays[i];
  if (o < 0 || d < 0 || o - d !== s[9]) throw Error("score " + i);
  rows.push([...s, games[s[0]][1], o, d, people[a], people[b]]);
}
fs.writeFileSync(
  path.join(__dirname, "redzone.json"),
  JSON.stringify({ teams, rows }),
);
