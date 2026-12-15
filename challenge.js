"use strict";
(() => {
  const el = (id) => document.getElementById(id),
    set = (id, text) => (el(id).textContent = text);
  const label = (c) => (c ? "Dropback" : "Run"),
    pct = (p) => Math.round(Math.max(p, 1 - p) * 100) + "%";
  const prediction = (p) => label(p >= 0.5) + " " + pct(p);
  const ord = ["", "1st", "2nd", "3rd", "4th"];
  const cities =
    "Arizona|Atlanta|Baltimore|Buffalo|Carolina|Chicago|Cincinnati|Cleveland|Dallas|Denver|Detroit|Green Bay|Houston|Indianapolis|Jacksonville|Kansas City|LA Rams|LA Chargers|Las Vegas|Miami|Minnesota|New England|New Orleans|NY Giants|NY Jets|Philadelphia|Pittsburgh|Seattle|San Francisco|Tampa Bay|Tennessee|Washington".split(
      "|",
    );
  let db, game, idx, choices, reads;
  const param = Number(new URLSearchParams(location.search).get("set"));
  let seed =
    Number.isSafeInteger(param) && param > 0 && param <= 4294967295 ? param : 1;
  const score = () => [
    choices.filter((c, i) => c === game[i][11]).length,
    choices.filter((_, i) => reads[i].call === game[i][11]).length,
  ];
  function field(s) {
    const y = (yards) => 53 + yards * 11.2;
    let svg =
      '<defs><pattern id="hatch" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><path d="M0 0V14" stroke="#ffffff" opacity=".055" stroke-width="6"/></pattern></defs>';
    svg +=
      '<rect width="640" height="305" fill="#17554b"/><rect width="640" height="53" fill="#103735"/><rect width="640" height="53" fill="url(#hatch)"/>';
    svg +=
      '<text x="320" y="38" text-anchor="middle" font-size="33" font-weight="900" letter-spacing="6" fill="#e0f5e8">' +
      cities[s[3]].toUpperCase() +
      "</text>";
    for (let i = 0; i <= 22; i++) {
      const v = y(i);
      if (i % 10 === 0)
        svg +=
          '<rect width="640" y="' +
          v +
          '" height="56" fill="#67ae83" opacity=".15"/>';
      if (i % 5 === 0)
        svg +=
          '<path d="M0 ' +
          v +
          'H640" stroke="white" opacity="' +
          (i ? ".55" : "1") +
          '" stroke-width="' +
          (i ? 1.5 : 4) +
          '"/>';
      else
        for (const x of [8, 259, 369, 620])
          svg +=
            '<path d="M' +
            x +
            " " +
            v +
            'h12" stroke="#fff" opacity=".8" stroke-width="2"/>';
      if (i && i % 10 === 0)
        for (const x of [86, 554])
          svg +=
            '<text transform="translate(' +
            x +
            " " +
            v +
            ") rotate(" +
            (x < 320 ? 90 : -90) +
            ')" text-anchor="middle" y="11" font-size="32" font-weight="900" fill="#f0f8e9" opacity=".86">' +
            i +
            "</text>";
    }
    if (s[6] > s[5])
      svg +=
        '<path d="M0 ' +
        y(s[6] - s[5]) +
        'H640" stroke="#fce046" stroke-width="4"/>';
    svg +=
      '<g transform="translate(0 ' +
      y(s[6]) +
      ')"><path d="M0 0H640" stroke="#061e3c" stroke-width="7"/><path d="M0 0H640" stroke="#65deff" stroke-width="4"/><g transform="translate(320 0)"><g id="pigskin"><path d="M0 -22 Q22 0 0 22 Q-22 0 0 -22" fill="#854427" stroke="#fff" stroke-width="3"/><path d="M0 -9V9M-5 -5H5M-5 0H5M-5 5H5" stroke="white" stroke-width="2"/></g></g></g>';
    el("field").innerHTML = svg;
  }
  function bar() {
    const [a, b] = score();
    set("you", a);
    set("cpu", b);
    set("snap", "Snap " + (idx + 1) + " / 5");
    el("progress").innerHTML = game
      .map(
        (s, i) =>
          '<i class="' +
          (i < choices.length
            ? s[11] === choices[i]
              ? "hit"
              : "miss"
            : i === idx
              ? "current"
              : "") +
          '"></i>',
      )
      .join("");
  }
  function focus(id) {
    el(id).focus({ preventScroll: true });
    const rect = el(id).getBoundingClientRect();
    if (rect.bottom > innerHeight || rect.top < 0)
      el(id).scrollIntoView({ block: "center" });
  }
  function ask(move) {
    const s = game[idx],
      o = db.teams[s[2]],
      d = db.teams[s[3]];
    el("answer").hidden = true;
    el("ask").hidden = false;
    bar();
    el("attack").innerHTML = "<small>Offense</small>" + o + " " + s[17];
    el("defend").innerHTML = "<small>Defense</small>" + s[18] + " " + d;
    el("time").innerHTML =
      "<small>Q" +
      s[7] +
      "</small>" +
      Math.floor(s[8] / 60) +
      ":" +
      String(s[8] % 60).padStart(2, "0");
    field(s);
    el("context").innerHTML =
      "<span>Ball on " + d + " " + s[6] + "</span><span>" + s[16] + "</span>";
    set("ball", cities[s[2]] + " has the ball");
    set("down", ord[s[4]] + " & " + (s[5] === s[6] ? "goal" : s[5]));
    set(
      "look",
      (s[10] ? "Shotgun" : "No shotgun") +
        " · " +
        s[6] +
        (s[6] === 1 ? " yard" : " yards") +
        " to the end zone",
    );
    if (move) {
      el("game").scrollIntoView({ block: "nearest" });
      focus("down");
    }
  }
  function choose(g) {
    if (choices.length !== idx || idx >= 5) return;
    const s = game[idx],
      r = reads[idx];
    const gain = s[13];
    if (gain && s[14] !== 3 && s[6] - gain <= 22 && s[6] >= gain)
      el("pigskin").style.transform = "translateY(" + -gain * 11.2 + "px)";
    el("context").innerHTML =
      "<span>At snap · " +
      db.teams[s[3]] +
      " " +
      s[6] +
      "</span><span>" +
      (s[10] ? "Shotgun" : "No shotgun") +
      "</span>";
    choices.push(g);
    bar();
    el("ask").hidden = true;
    el("answer").hidden = false;
    set(
      "picked",
      "You chose " +
        label(g).toLowerCase() +
        " · " +
        (g === s[11] ? "Correct" : "Miss"),
    );
    set(
      "outcome",
      label(s[11]) +
        " · " +
        (s[15] ? "TD" : (s[13] > 0 ? "+" : "") + s[13] + " yd"),
    );
    set(
      "gain",
      [
        [s[19], s[14] === 4 ? s[20] : ""].filter(Boolean).join(" → "),
        [
          "Rush",
          "Sack",
          "Scramble",
          "Interception",
          "Completion",
          "Pass attempt",
        ][s[14]],
      ]
        .filter(Boolean)
        .join(" · "),
    );
    set("blind", prediction(r.masked));
    set("full", prediction(r.p));
    set("next", idx === 4 ? "See final score →" : "Next snap →");
    set(
      "announce",
      ["picked", "outcome", "gain"].map((id) => el(id).textContent).join(". ") +
        ". Model picked " +
        prediction(r.p),
    );
    focus("next");
  }
  function final() {
    el("game").hidden = true;
    el("final").hidden = false;
    const [a, b] = score();
    set(
      "finish",
      a > b ? "You beat the model" : a === b ? "Tie game" : "The model wins",
    );
    set("summary", "You " + a + " · Model " + b);
    el("recap").innerHTML = game
      .map(
        (s, i) =>
          "<tr><th>" +
          db.teams[s[2]] +
          "</th>" +
          [choices[i], reads[i].call]
            .map(
              (c) =>
                '<td class="' +
                (c === s[11] ? "good" : "") +
                '">' +
                label(c) +
                "</td>",
            )
            .join("") +
          "<td>" +
          label(s[11]) +
          "</td></tr>",
      )
      .join("");
    set("shareNote", "");
    focus("summary");
  }
  function start(move = false) {
    idx = 0;
    choices = [];
    game = RedZone.deck(db.rows, seed);
    reads = game.map(RedZone.read);
    el("loading").hidden = el("final").hidden = true;
    el("game").hidden = false;
    ask(move);
  }
  el("run").onclick = () => choose(0);
  el("drop").onclick = () => choose(1);
  el("next").onclick = () => {
    if (choices.length !== idx + 1) return;
    if (++idx === 5) final();
    else ask(true);
  };
  el("again").onclick = () => {
    seed = seed === 4294967295 ? 1 : seed + 1;
    const u = new URL(location.href);
    u.searchParams.set("set", seed);
    history.replaceState(null, "", u);
    start(true);
  };
  el("share").onclick = async () => {
    const [a, b] = score(),
      u = new URL("redzone.html", location.href);
    if (seed !== 1) u.searchParams.set("set", seed);
    const message =
      "I got " +
      a +
      "/5 on Read the Field. The model got " +
      b +
      "/5. Try the same five NFL plays. " +
      u.href;
    try {
      await navigator.clipboard.writeText(message);
      set("shareNote", "Copied your score and a link to these five plays.");
    } catch {
      set("shareNote", message);
    }
  };
  fetch("redzone.json")
    .then((res) => {
      if (!res.ok) throw Error();
      return res.json();
    })
    .then((data) => {
      db = data;
      start();
    })
    .catch(() => {
      el("game").hidden = true;
      el("loading").hidden = false;
      el("loading").innerHTML =
        'Couldn’t load the plays. <a href="">Try again</a> or <a href="film.html?tracker=1">open game film</a>.';
    });
})();
