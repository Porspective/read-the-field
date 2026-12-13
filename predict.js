"use strict";
const FilmModel = (() => {
  const host = document.getElementById("modelSlot");
  if (!host.shadowRoot)
    host
      .attachShadow({ mode: "open" })
      .append(host.querySelector("template").content);
  const root = host.shadowRoot;
  const el = (id) => root.getElementById(id);
  let failed = false;
  let activeKey,
    raw,
    match = null,
    sampleRead,
    initialized = false,
    editing = false,
    poolSnaps;
  const seasons = new Map();
  function setPool(before = "") {
    if (!seasons.has(before)) {
      const snaps = before
        ? db.snaps.filter((r) => season(r) < before)
        : db.snaps;
      seasons.set(before, [
        snaps,
        Forecast.trained(before ? Number(before) - 1 : 2025),
        Forecast.direction(snaps),
      ]);
    }
    [poolSnaps, predict, direct] = seasons.get(before);
  }
  function select(key, unmarked = false) {
    activeKey = key;
    raw = unmarked;
    match = null;
    sampleRead = null;
    if (initialized) {
      quiz(false);
      defaults();
      if (key === "buffalo") sampleRead = readForFilm();
    }
  }
  function fromBroadcast(idx, alignment) {
    if (
      !initialized ||
      activeKey ||
      editing ||
      (match?.idx === idx && match.alignment === alignment) ||
      idx == null
    )
      return;
    match = { idx, alignment };
    defaults();
  }
  function context() {
    el("context").textContent = editing
      ? activeKey === "smu" && !raw
        ? "Custom NFL situation · The guided college read stays separate."
        : "Custom situation · Pin this read to apply it to the film."
      : match
        ? "Possible scoreboard match · Only prior seasons are included."
        : activeKey === "buffalo"
          ? "Buffalo at Chicago · 2021 preseason. The model compares this snap with later NFL seasons (2023–25)."
          : activeKey === "smu" && !raw
            ? "SMU uses its own game log on the film. Explore a separate NFL situation here."
            : "Example NFL situation · Adjust the inputs to match your film before pinning.";
    el("feedback").textContent = "";
    el("attach").hidden = activeKey === "smu" && !raw;
  }
  function preview() {
    const r = readForFilm();
    document.getElementById("pinPreview").textContent = r
      ? r.label + " · " + ordinal[r.down] + " & " + r.yards + " · " + r.detail
      : "Check the game situation.";
  }
  const number = (n) => n.toLocaleString("en-US");
  const pct = (p) => (100 * p).toFixed(1) + "%";
  const signed = (n) => (n > 0 ? "+" + n : String(n));
  const clock = (t) =>
    Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
  const ordinal = ["", "1st", "2nd", "3rd", "4th"];
  const sides = [
    "Unmapped",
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
  const names =
    "Cardinals|Falcons|Ravens|Bills|Panthers|Bears|Bengals|Browns|Cowboys|Broncos|Lions|Packers|Texans|Colts|Jaguars|Chiefs|Rams|Chargers|Raiders|Dolphins|Vikings|Patriots|Saints|Giants|Jets|Eagles|Steelers|Seahawks|49ers|Buccaneers|Titans|Commanders".split(
      "|",
    );
  const call = (n) => (n ? "Dropback" : "Run");
  const gunText = (g) =>
    g === 1 ? "Shotgun" : g === 0 ? "Other alignment" : "Any alignment";
  const outcome = (s) =>
    ["Run", "Sack", "Scramble", "Intercepted", "Complete", "Incomplete"][
      s[14]
    ] + (s[15] ? " · TD" : "");
  const input = (id) => Number(el(id).value);
  const scope = el("scope"),
    form = el("setup");
  let gun = 1,
    page = 0,
    zone = 0,
    all = false,
    rows = [],
    db,
    predict,
    direct,
    archiveModel,
    test;
  const size = 8;
  const season = (p) => db.games[p[0]][0].slice(0, 4);
  const combo = (s) => db.teams[s[2]] + " vs " + db.teams[s[3]];
  function defaults() {
    editing = false;
    const s = match ? db.snaps[match.idx] : null;
    setPool(s ? season(s) : "");
    context();
    for (const [key, v] of Object.entries({
      off: 15,
      def: 3,
      down: 3,
      distance: 6,
      goal: 36,
      qtr: 3,
      clock: "08:15",
      margin: -3,
      season: "",
      call: "",
    }))
      el(key).value = v;
    gun = 1;
    if (s || activeKey === "buffalo") {
      const row = s
        ? s.slice(2, 10)
        : [
            db.teams.indexOf("BUF"),
            db.teams.indexOf("CHI"),
            4,
            1,
            14,
            1,
            602,
            0,
          ];
      [
        "off",
        "def",
        "down",
        "distance",
        "goal",
        "qtr",
        "clock",
        "margin",
      ].forEach(
        (key, i) => (el(key).value = key === "clock" ? clock(row[i]) : row[i]),
      );
      gun = match?.alignment ?? 0;
    }
    scope.value = "team";
    all = false;
    zone = page = 0;
    refresh();
  }
  function read() {
    const [m, s] = el("clock").value.split(":").map(Number);
    return [
      null,
      null,
      input("off"),
      input("def"),
      input("down"),
      input("distance"),
      input("goal"),
      input("qtr"),
      60 * m + s,
      input("margin"),
      gun,
    ];
  }
  function refresh() {
    const s = read(),
      o = s[2],
      d = s[3],
      team = db.teams[o],
      opp = db.teams[d];
    for (const btn of el("guns").children)
      btn.setAttribute("aria-pressed", Number(btn.dataset.gun) === gun);
    for (const opt of el("def").options) opt.disabled = Number(opt.value) === o;
    const error = !form.checkValidity()
      ? "Use whole numbers and a quarter clock from 0:00 to 15:00."
      : s[5] > s[6]
        ? "Yards to go can’t exceed yards to goal."
        : "";
    el("invalid").hidden = !error;
    el("invalid").textContent = error;
    for (const id of ["comparison", "archive"]) el(id).hidden = !!error;
    root.querySelector(".tendencies").hidden = !!error;
    preview();
    if (error) return;
    const { base, p, attack, defense } = predict(s);
    el("match").textContent = combo(s);
    el("pick").firstElementChild.textContent = call(p >= 0.5);
    el("pick").lastElementChild.textContent =
      Math.min(99, Math.round(Math.max(p, 1 - p) * 100)) + "%";
    el("pick").style.color = p >= 0.5 ? "var(--lime)" : "var(--aqua)";
    const drop = Math.min(99, Math.max(1, Math.round(100 * p)));
    root.querySelector(".split i").style.width = drop + "%";
    el("odds").innerHTML =
      '<span style="color:var(--lime)">Dropback ' +
      drop +
      '%</span><span style="color:var(--aqua)">Run ' +
      (100 - drop) +
      "%</span>";
    const area = direct(s, p >= 0.5);
    el("lean").textContent = area
      ? "If " +
        (p >= 0.5 ? "pass" : "run") +
        " · " +
        sides[area.zone] +
        " leads at " +
        pct(area.p) +
        (area.n < 10 ? " · Limited team data" : "")
      : "No direction data here.";
    const effect = (n) => (n > 0 ? "+" : "") + (n * 100).toFixed(1);
    el("why").textContent =
      "League dropback estimate " +
      pct(base) +
      ". " +
      team +
      " offense " +
      effect(attack) +
      " pts · " +
      opp +
      " defense " +
      effect(defense) +
      " pts." +
      (Math.abs(p - 0.5) < 0.05 ? " Close call." : "");

    const prev = scope.value;
    scope.replaceChildren(
      new Option(team + " offense", "team"),
      new Option("Against " + opp, "opponent"),
      new Option(team + " vs " + opp, "pair"),
      new Option("All teams", "league"),
    );
    scope.value = prev || "team";
    const b = Forecast.band(s[5]);
    const down = ordinal[s[4]] + " & " + Forecast.bands[b];
    const matches = poolSnaps.filter((r) => {
      if (scope.value !== "league" && scope.value !== "opponent" && r[2] !== o)
        return false;
      if ((scope.value === "opponent" || scope.value === "pair") && r[3] !== d)
        return false;
      return (
        r[4] === s[4] &&
        Forecast.band(r[5]) === b &&
        (gun === -1 || gun === r[10])
      );
    });
    const passed = matches.reduce((n, r) => n + r[11], 0);
    el("basis").textContent =
      down +
      " · " +
      gunText(gun) +
      " · " +
      number(matches.length) +
      " snaps" +
      (matches.length
        ? " · " + pct(passed / matches.length) + " dropbacks"
        : "") +
      (matches.length < 20 ? " · Small sample" : "");
    renderMap(matches);
    el("all").setAttribute("aria-pressed", all);
    el("all").textContent = all ? "Similar only" : "All situations";
    const pool = all
      ? poolSnaps.filter(
          (r) =>
            (scope.value === "league" ||
              scope.value === "opponent" ||
              r[2] === o) &&
            (scope.value === "team" || scope.value === "league" || r[3] === d),
        )
      : matches;
    const yr = el("season").value,
      kind = el("call").value;
    rows = pool
      .filter(
        (r) =>
          (!zone || r[12] === zone) &&
          (!yr || season(r) === yr) &&
          (kind === "" || r[11] === Number(kind)),
      )
      .reverse();
    el("clear").hidden = !zone;
    el("explain").textContent =
      scope.selectedOptions[0].text +
      " · " +
      (all ? "All situations" : down + " · " + gunText(gun)) +
      (zone ? " · " + sides[zone] : "");
    page = 0;
    list();
  }
  function renderMap(matches) {
    const hits = Array(10).fill(0);
    for (const r of matches) hits[r[12]]++;
    const n = matches.length - hits[0],
      peak = Math.max(0, ...hits.slice(1));
    el("zones").replaceChildren();
    for (const [label, start] of [
      ["Deep pass", 7],
      ["Short pass", 4],
      ["Run", 1],
    ]) {
      const row = document.createElement("div");
      row.className = "zoneRow";
      row.innerHTML = "<b>" + label + "</b>";
      for (let i = start; i < start + 3; i++) {
        const k = hits[i],
          share = n ? Math.round((100 * k) / n) + "%" : "—";
        const button = document.createElement("button");
        button.disabled = !k;
        button.innerHTML =
          share +
          "<small>" +
          number(k) +
          " " +
          (k === 1 ? "play" : "plays") +
          "</small>";
        button.setAttribute(
          "aria-label",
          sides[i] + ", " + share + ", " + k + " plays",
        );
        button.setAttribute("aria-pressed", i === zone);
        const intensity = peak ? k / peak : 0;
        button.style.background =
          k === peak && peak
            ? "#daff59"
            : "rgba(69,208,179," + (0.055 + 0.62 * intensity) + ")";
        if (k === peak && peak) button.style.color = "var(--ink)";
        button.onclick = () => {
          zone = i === zone ? 0 : i;
          all = false;
          el("call").value = el("season").value = "";
          refresh();
          el("archive").scrollIntoView({ block: "nearest" });
          el("clear").hidden
            ? el("all").focus({ preventScroll: true })
            : el("clear").focus({ preventScroll: true });
        };
        row.append(button);
      }
      el("zones").append(row);
    }
    el("location").textContent = n
      ? "Select a zone to see its plays. " +
        number(n) +
        " mapped · " +
        number(hits[0]) +
        " without a direction."
      : "No mapped plays here. Try all teams or another alignment.";
  }
  function list() {
    const start = page * size;
    el("count").textContent = number(rows.length);
    el("list").innerHTML =
      rows
        .slice(start, start + size)
        .map(
          (s) =>
            '<div class="play"><time>' +
            db.games[s[0]][1] +
            "</time><b>" +
            combo(s) +
            "</b><small>Q" +
            s[7] +
            " " +
            clock(s[8]) +
            "</small><small>" +
            s[6] +
            " to goal</small><span>" +
            ordinal[s[4]] +
            " &amp; " +
            s[5] +
            "</span><span>" +
            sides[s[12]] +
            "<br><small>" +
            outcome(s) +
            "</small></span><b>" +
            signed(s[13]) +
            " yd</b></div>",
        )
        .join("") ||
      "<p>No plays fit. Try all situations or clear a filter.</p>";
    el("page").textContent = rows.length
      ? number(start + 1) +
        "–" +
        number(Math.min(start + size, rows.length)) +
        " of " +
        number(rows.length)
      : "0 plays";
    el("prev").disabled = !page;
    el("more").disabled = start + size >= rows.length;
  }
  function setup() {
    for (const id of ["off", "def"])
      db.teams.forEach((t, i) =>
        el(id).add(new Option(t + " · " + names[i], i)),
      );
    form.onsubmit = (e) => e.preventDefault();
    const edit = () => {
      editing = true;
      context();
    };
    form.oninput = (e) => {
      edit();
      if (input("off") === input("def"))
        el("def").value = (input("off") + 1) % 32;
      all = false;
      zone = 0;
      refresh();
    };
    for (const b of el("guns").children)
      b.onclick = () => {
        edit();
        gun = Number(b.dataset.gun);
        zone = 0;
        all = false;
        refresh();
      };
    el("reset").onclick = defaults;
    el("all").onclick = () => {
      all = !all;
      zone = 0;
      refresh();
    };
    el("clear").onclick = () => {
      zone = 0;
      refresh();
    };
    scope.onchange = () => {
      zone = 0;
      refresh();
    };
    el("season").onchange = el("call").onchange = refresh;
    el("prev").onclick = () => {
      if (page > 0) {
        page--;
        list();
      }
    };
    el("more").onclick = () => {
      if ((page + 1) * size < rows.length) {
        page++;
        list();
      }
    };
    defaults();
  }
  function measure() {
    const train = db.snaps.filter((p) => season(p) < "2025");
    test = db.snaps.slice(train.length);
    archiveModel = Forecast.trained(2024);
    const a = Forecast.evaluate(test, archiveModel),
      b = Forecast.evaluate(test, archiveModel, true);
    el("test").textContent =
      "Trained on " +
      number(train.length) +
      " snaps from 2023–24. Picked the right call on " +
      number(a.correct) +
      " of " +
      number(a.n) +
      " snaps in 2025 with alignment known.";
    const z = Forecast.checkDirection(
      test,
      archiveModel,
      Forecast.direction(train),
    );
    el("exact").textContent =
      "Harder test · The model got both the call and its area right on " +
      number(z.hits) +
      " of " +
      number(z.n) +
      " mapped snaps (" +
      pct(z.hits / z.n) +
      ").";
    el("scores").innerHTML = [
      ["With alignment", a.correct],
      ["Without alignment", b.correct],
      ["Always dropback", a.baseline],
    ]
      .map(
        ([label, n]) =>
          '<div class="metric"><span>' +
          label +
          '</span><i style="width:' +
          pct(n / a.n) +
          '"></i><b>' +
          pct(n / a.n) +
          "</b></div>",
      )
      .join("");
  }
  let game = [],
    round = 0,
    human = 0,
    machine = 0,
    answered = false;
  function quiz(on) {
    el("research").hidden = el("challenge").hidden = on;
    el("quiz").hidden = !on;
    el("sub").textContent = on
      ? "Five real snaps from 2025. Can you beat the model?"
      : number(db.snaps.length) +
        " snaps · " +
        db.teams.length +
        " NFL teams · 2023–25";
    if (!on) return;
    round = human = machine = 0;
    game = [];
    while (game.length < 5) {
      const r = test[Math.floor(Math.random() * test.length)];
      if (!game.includes(r)) game.push(r);
    }
    ask();
  }
  function scores() {
    el("score").textContent = "You " + human + "  /  Model " + machine;
  }
  function ask() {
    answered = false;
    const s = game[round];
    el("round").textContent =
      "Snap " + (round + 1) + " of 5 · " + db.games[s[0]][1];
    el("question").innerHTML =
      combo(s) +
      " · " +
      ordinal[s[4]] +
      " &amp; " +
      s[5] +
      "<p>Q" +
      s[7] +
      " · " +
      clock(s[8]) +
      " · " +
      db.teams[s[2]] +
      (s[9] ? (s[9] > 0 ? " up " : " down ") + Math.abs(s[9]) : " tied") +
      " · " +
      s[6] +
      " yd to goal · " +
      gunText(s[10]) +
      "</p>";
    scores();
    el("result").textContent = "";
    el("answers").hidden = false;
    el("next").hidden = true;
    el("answers").firstElementChild.focus({ preventScroll: true });
  }
  function guess(g) {
    if (answered) return;
    answered = true;
    const s = game[round],
      p = archiveModel(s.slice(0, 11)).p,
      m = Number(p >= 0.5);
    human += Number(g === s[11]);
    machine += Number(m === s[11]);
    scores();
    el("answers").hidden = true;
    el("result").innerHTML =
      "<strong>" +
      call(s[11]) +
      " · " +
      outcome(s) +
      (s[12] ? " · " + sides[s[12]] : "") +
      " · " +
      signed(s[13]) +
      " yd</strong><p>You picked " +
      call(g) +
      ". The model picked " +
      call(m) +
      " at " +
      pct(Math.max(p, 1 - p)) +
      ".</p>" +
      (round === 4
        ? "<br><b>" +
          (human === machine
            ? "Tie game."
            : human > machine
              ? "You beat the model."
              : "The model wins.") +
          "</b>"
        : "");
    el("next").hidden = false;
    el("next").textContent = round === 4 ? "Play again" : "Next snap →";
    el("next").focus({ preventScroll: true });
  }
  function readForFilm() {
    if (!db || !form.checkValidity()) return null;
    const s = read();
    if (s[5] > s[6]) return null;
    const { p } = predict(s),
      drop = p >= 0.5,
      area = direct(s, drop);
    return {
      team: db.teams[s[2]],
      down: s[4],
      yards: s[5],
      pick: call(drop),
      label: combo(s) + " · Q" + s[7] + " " + clock(s[8]),
      detail:
        (area ? sides[area.zone] + " · " : "") +
        Math.min(99, Math.round(100 * Math.max(p, 1 - p))) +
        "% " +
        call(drop).toLowerCase(),
      area: area ? sides[area.zone] : "",
      situation: s.slice(2, 11),
    };
  }
  async function init() {
    try {
      db = await loadSnaps();
      measure();
      setup();
      initialized = true;
      FilmRead.refreshQuick();
      if (activeKey === "buffalo") sampleRead = readForFilm();
      el("attach").onclick = () => {
        if (!ready || endedFeed) {
          el("feedback").textContent = "Open film before pinning.";
          return;
        }
        FilmRead.pinNFL();
        el("feedback").textContent =
          document.getElementById("callNote").textContent;
      };
      el("challenge").disabled = false;
      el("challenge").onclick = () => quiz(true);
      el("exit").onclick = () => {
        quiz(false);
        el("challenge").focus();
      };
      el("next").onclick = () => {
        if (!answered) return;
        if (++round === 5) quiz(true);
        else ask();
      };
      for (const btn of el("answers").children)
        btn.onclick = () => guess(Number(btn.dataset.guess));
      quiz(false);
      el("app").hidden = false;
      if (ready) draw();
    } catch (e) {
      failed = true;
      el("error").hidden = false;
      if (ready) draw();
      el("sub").textContent = "Play history unavailable.";
      console.error(e);
    }
  }
  return {
    tendency: (down, yards, look) =>
      db && Forecast.tendency(db.snaps, down, yards, look),
    get matched() {
      return !!match;
    },
    init,
    select,
    fromBroadcast,
    readForFilm: () => (initialized ? readForFilm() : null),
    get failed() {
      return failed;
    },
    get buffalo() {
      return sampleRead;
    },
  };
})();
