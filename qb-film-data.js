"use strict";
// Reference pixels at 720×405. Each candidate is marked at the decision frame.
// Calibration is approximate, based on yard lines and hashes in that view.
// [downfield pixels per yard, lateral pixels per yard, yard stripe dx/dy].
const FilmPlays = [
  {
    id: "la",
    teams: "Buffalo at LA",
    quarter: 3,
    down: "3rd & 8",
    qb: "Josh Allen",
    cut: 2.3,
    passer: [193, 201],
    scale: [29, 10, -0.08],
    options: [
      ["Far side", 522, 76, 515, 125],
      ["Middle", 625, 214, 628, 279],
      ["Near side", 554, 230, 544, 284],
    ],
    coverage: [
      [676, 139],
      [708, 295],
      [424, 157],
      [392, 195],
      [289, 231],
      [344, 180],
    ],
    answer: 1,
    target: "Khalil Shakir",
    yards: 51,
  },
  {
    id: "ari",
    teams: "Arizona at Green Bay",
    quarter: 2,
    down: "3rd & 5",
    qb: "Jordan Love",
    cut: 2,
    passer: [188, 162],
    scale: [27, 10, 0.46],
    options: [
      ["Inside", 546, 175, 539, 219],
      ["Outside", 587, 234, 580, 271],
      ["Near side", 501, 271, 502, 318],
    ],
    coverage: [
      [557, 202],
      [625, 269],
      [605, 321],
      [682, 219],
      [611, 122],
      [492, 128],
      [412, 108],
      [290, 191],
    ],
    answer: 1,
    target: "Romeo Doubs",
    yards: 10,
  },
  {
    id: "gb",
    teams: "Green Bay vs Philadelphia",
    quarter: 3,
    down: "2nd & 7",
    qb: "Jalen Hurts",
    cut: 1.8,
    passer: [552, 190],
    scale: [-26, 9, -0.38],
    options: [
      ["Far side", 280, 61, 278, 99],
      ["Middle", 292, 177, 288, 222],
      ["Near side", 229, 285, 242, 319],
    ],
    coverage: [
      [200, 92],
      [143, 129],
      [233, 167],
      [261, 227],
      [221, 238],
      [201, 338],
      [416, 190],
      [457, 221],
    ],
    answer: 0,
    target: "A.J. Brown",
    yards: 67,
  },
  {
    id: "mia",
    teams: "Buffalo at Miami",
    quarter: 1,
    down: "4th & 3",
    qb: "Josh Allen",
    cut: 1.7,
    passer: [166, 197],
    scale: [33, 11, 0.1],
    options: [
      ["In motion", 339, 128, 342, 169],
      ["Checkdown", 162, 188, 162, 235],
      ["Near side", 481, 204, 472, 267],
    ],
    coverage: [
      [310, 164],
      [506, 131],
      [545, 201],
      [628, 221],
      [416, 287],
      [366, 219],
      [436, 188],
      [633, 151],
    ],
    answer: 0,
    target: "James Cook",
    yards: 17,
  },
  {
    id: "sea",
    teams: "Buffalo at Seattle",
    quarter: 2,
    down: "2nd & 10",
    qb: "Josh Allen",
    cut: 2.6,
    passer: [490, 205],
    scale: [-34, 10, -0.47],
    options: [
      ["Far side", 488, 69, 493, 116],
      ["Inside", 143, 161, 134, 211],
      ["Near side", 80, 189, 76, 247],
    ],
    coverage: [
      [173, 85],
      [377, 212],
      [354, 171],
      [487, 169],
      [5, 288],
    ],
    answer: 2,
    target: "Dalton Kincaid",
    yards: 12,
  },
];
function filmInputs({
  passer: [x, y],
  scale: [sx, sy, slope],
  options,
  coverage,
}) {
  function place([u, v]) {
    const cross = ((v - y) / sy) * Math.sign(sx);
    const depth = (u - x - slope * (v - y)) / sx;
    return [[cross, depth]];
  }
  return {
    options: options.map((r) => ({ path: place(r.slice(3)) })),
    defenders: coverage.map(place),
  };
}
if (typeof module !== "undefined") module.exports = { FilmPlays, filmInputs };
