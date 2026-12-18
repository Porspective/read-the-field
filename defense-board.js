"use strict";
const Board = (() => {
  const { rules, spots } = DefenseData;
  const ice = "#7eeaff",
    green = "#daff59",
    bg = "#092026",
    white = "#eff7ed";
  const svg = (box, content, label) =>
    '<svg viewBox="0 0 ' +
    box +
    '" class="' +
    (label ? "field" : "mini") +
    '" ' +
    (label ? 'role="img" aria-label="' + label + '"' : 'aria-hidden="true"') +
    ">" +
    content +
    "</svg>";
  const text = (x, y, s, color = white, size = 17) =>
    `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-family="Menlo,monospace" font-size="${size}" font-weight="700" fill="${color}">${s}</text>`;
  const circle = (x, y, r, fill, stroke = bg, w = 2) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
  const line = (a, b, color, w = 2, dash = "") =>
    `<path d="M${a} L${b}" fill="none" stroke="${color}" stroke-width="${w}" stroke-dasharray="${dash}" stroke-linecap="round"/>`;
  function mini(key) {
    const { deep, man } = rules[key];
    let s = '<rect width="150" height="84" rx="8" fill="#103632"/>';
    for (let x of [15, 45, 75, 105, 135])
      s += line([x, 9], [x, 75], "#275451", 1.3, "3 6");
    for (let i = 0; i < deep; i++) {
      const w = 142 / deep,
        cx = 4 + w * (i + 0.5);
      s +=
        `<rect x="${6 + w * i}" y="7" width="${w - 4}" height="30" fill="#214e4e" rx="8"/>` +
        circle(cx, 22, 6, ice, ice);
    }
    for (let i = 0, n = man ? 5 : 7 - deep; i < n; i++) {
      const x = 5 + (140 * (i + 0.5)) / n;
      if (man)
        s +=
          line([x, 48], [x + (i % 2 ? 6 : -5), 69], white, 2.2) +
          circle(x + (i % 2 ? 6 : -5), 69, 4, bg, white);
      else
        s += `<ellipse cx="${x}" cy="58" rx="${62 / n}" ry="14" fill="#23524c"/>`;
      s += circle(x, man ? 48 : 58, 5, ice, ice);
    }
    return svg("150 84", s);
  }
  function ink(marks) {
    return marks
      .map(([x, y, dx, dy], i) => {
        const a = x + dx,
          b = y + dy;
        return (
          line([x, y - 3], [a, b], bg, 4) +
          line([x, y - 3], [a, b], ice, 2) +
          `<ellipse cx="${x}" cy="${y}" rx="22" ry="7" stroke="${bg}" stroke-width="5" fill="#82ebff25"/><ellipse cx="${x}" cy="${y}" rx="22" ry="7" stroke="${ice}" stroke-width="3" fill="none"/>` +
          circle(a, b, 14, bg, ice, 2) +
          text(a, b, i + 1, ice, 17)
        );
      })
      .join("");
  }
  function field(
    code,
    mission = null,
    choices = [],
    solved = false,
    preview = -1,
    mistake = 0,
  ) {
    const r = rules[code],
      n = r.deep;
    const aiming = mission && !solved,
      origin = mission?.[1],
      goal = mission?.[3][0];
    let s = '<rect width="720" height="405" fill="#0d3532"/>';
    for (let y = 15; y < 405; y += 54) {
      if (y % 108 === 15)
        s += `<rect y="${y}" width="720" height="54" fill="#103d37"/>`;
      s += line([0, y], [720, y], "#2b514a", 1);
      for (const x of [29, 289, 431, 691])
        for (let j = 0; j < 5; j++)
          s += line([x, y + j * 10.8], [x + 8, y + j * 10.8], "#63867c", 1);
    }
    const deep = Array.from({ length: n }, (_, i) => [
      24 + (672 * (i + 0.5)) / n,
      88,
    ]);
    const threats = [
      [105, 316, 135, 74],
      [245, 316, 270, 111],
      [360, 372, 466, 217],
      [472, 316, 517, 142],
      [614, 316, 613, 78],
    ];
    // Adapt the route example to the defender's assignment.
    if (mission && code === "2" && goal === "flat")
      threats[2] = [360, 372, 83, 226];
    if (mission && code === "2" && goal === "half")
      threats[0] = [105, 316, 54, 224];
    if (mission && code === "3" && goal === "left")
      threats[1] = [245, 316, 85, 221];
    if (mission && code === "3" && goal === "mid")
      threats[1] = [245, 316, 355, 70];
    const under = r.man
      ? [
          [151, 132],
          [260, 155],
          [449, 236],
          [501, 173],
          [609, 124],
        ]
      : Array.from({ length: 7 - n }, (_, i) => [
          24 + (672 * (i + 0.5)) / (7 - n),
          211,
        ]);
    if (code === "1") under.push([361, 191]);

    const all = [...deep, ...under];
    let replace = -1;
    if (mission) {
      const [gx, gy] = spots[goal];
      const distances = all.map(
        ([x, y], i) =>
          Math.hypot(x - gx, y - gy) + (r.man && i < n && gy > 100 ? 500 : 0),
      );
      if (r.man && ["out", "trail", "back"].includes(goal))
        replace = n + { out: 0, trail: 3, back: 2 }[goal];
      else if (code === "0" && goal === "left") replace = 0;
      else replace = distances.indexOf(Math.min(...distances));
    }
    for (const [i, [x, y]] of deep.entries()) {
      const w = 672 / n - 8;
      s += `<rect x="${x - w / 2}" y="25" width="${w}" height="111" rx="22" stroke="#63e4f8" stroke-opacity=".66" stroke-dasharray="7 5" fill="#7eeaff20"/>`;
    }
    if (!r.man)
      under.forEach(([x, y]) => {
        s += `<ellipse cx="${x}" cy="${y}" rx="${315 / under.length}" ry="49" fill="#76c7ca22" stroke="#7eeaff75"/>`;
      });
    s += line([49, 295], [671, 295], "#96bcb4", 2, "7 7");
    for (const [i, [x, y, a, b]] of threats.entries()) {
      const to = i === 2 ? [x, 270] : [x, y - 50];
      s += line([x, y], to, "#c8ddce", 2) + line(to, [a, b], "#c8ddce", 2);
      const ang = (Math.atan2(b - to[1], a - to[0]) * 180) / Math.PI;
      s += `<path transform="translate(${a} ${b}) rotate(${ang})" d="M-13 -6L0 0L-13 6" fill="none" stroke="${white}" stroke-width="3"/>`;
      s += circle(x, y, 10, bg, white, 3);
      if (r.man && n + i !== replace)
        s += line(under[i], [a, b], ice, 2, "4 5");
    }
    all.forEach(([x, y], i) => {
      if (i !== replace) s += circle(x, y, 11, ice, bg, 3);
    });
    if (!mission) {
      s +=
        text(176, 369, "COVERAGE BOARD", white, 16) +
        text(577, 369, r.man ? "MAN UNDER" : "ZONE UNDER", ice, 16);
    } else {
      const [x, y] = origin;
      if (solved && mistake) {
        const [u, v] = spots[mission[3][mistake]];
        s +=
          line(origin, [u, v], "#ffb48e", 3, "4 6") +
          circle(u, v, 20, bg, "#ffb48e", 3) +
          text(u, v, "×", "#ffb48e", 26);
      }
      const pick = solved ? 0 : choices[preview];
      if (pick !== undefined) {
        const to = spots[mission[3][pick]].slice(0, 2);
        s += line(origin, to, bg, 7) + line(origin, to, green, 4, "7 6");
        if (solved)
          s +=
            '<g class="trace" style="--dx:' +
            (x - to[0]) +
            "px;--dy:" +
            (y - to[1]) +
            'px">' +
            circle(to[0], to[1], 12, green) +
            "</g>";
      }
      s += circle(x, y, 20, "#daff5930", green, 2) + circle(x, y, 12, green);
      const targets = mission[3].map((k) => spots[k]);
      const free = (t) =>
        t >= 36 &&
        t <= 684 &&
        targets.every(([a, b]) => Math.abs(t - a) > 57 || Math.abs(y - b) > 40);
      const tagX = [x - 60, x + 60].find(free) ?? (x < 330 ? x + 60 : x - 60);
      s +=
        `<rect x="${tagX - 30}" y="${y - 15}" width="60" height="30" rx="6" fill="${bg}"/>` +
        text(tagX, y, "YOU", green, 19);
      choices.forEach((which, k) => {
        const [a, b] = spots[mission[3][which]];
        if (solved && which !== 0) return;
        const col = solved || preview === k ? green : ice;
        s +=
          "<g " +
          (aiming ? 'data-spot="' + k + '"' : "") +
          ">" +
          circle(a, b, 36, "transparent", "none") +
          circle(a, b, 22, bg, col, 3) +
          text(a, b, solved ? "✓" : "ABC"[k], col, 25) +
          "</g>";
      });
    }
    return svg(
      "720 405",
      s,
      mission
        ? "Assignment board. Your defender is lime. Answer with the buttons below or beside the field."
        : "Coverage example. Blue defenders, white receiver routes.",
    );
  }
  return { ink, field, mini };
})();
