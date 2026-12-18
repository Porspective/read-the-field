"use strict";
(() => {
  const $ = (id) => document.getElementById(id),
    show = (id, v) => ($(id).hidden = !v),
    text = (id, t) => ($(id).textContent = t);
  const video = $("tape"),
    label = (b) => (b ? "Dropback" : "Run"),
    pad = (n) => String(n).padStart(2, "0"),
    clock = (t) => Math.floor(t / 60) + ":" + pad(Math.floor(t % 60));
  const pct = (p) => Math.round(p * 100) + "%";
  const examples = [
    {
      key: "buffalo",
      file: "clips/buffalo.webm",
      home: "Bills at Bears",
      title: "4th & 1",
      info: "Buffalo ball on the Chicago 14. Tie game, 10:02 left in the first quarter.",
      off: "BUF",
      def: "CHI",
      down: 4,
      y: 1,
      goal: 14,
      q: 1,
      sec: 602,
      lead: 0,
      gun: 0,
      cut: 1.25,
      reveal: 8.9,
      actual: 0,
      detail: "Devin Singletary ran 14 yards for a touchdown.",
      credit: "2021 NFL preseason · Ryan Dickey · CC BY 2.0",
    },
    {
      key: "smu",
      file: "sample.webm",
      home: "SMU vs Louisville",
      title: "3rd & 6",
      info: "SMU has the ball. Six yards move the chains.",
      off: "SMU",
      def: "Louisville",
      down: 3,
      y: 6,
      goal: 6,
      q: 4,
      sec: 582,
      gun: -1,
      cut: 0.08,
      reveal: 3.65,
      actual: 1,
      detail: "Kevin Jennings found Yamir Knight for the touchdown.",
      credit: "College · OutlawRun · CC BY-SA 4.0",
    },
    {
      key: "ucf",
      file: "clips/ucf.webm",
      home: "UCF vs FAU",
      title: "UCF has the ball",
      info: "No scoreboard. Read the formation before the snap.",
      off: "UCF",
      def: "FAU",
      gun: -1,
      cut: 0.06,
      reveal: 5.6,
      actual: 1,
      detail: "Milton threw to Davis for a touchdown.",
      credit: "College · Flickr 127662106@N04 · CC BY-SA 2.0",
    },
    {
      live: true,
      key: "la",
      file: "clips/qb/la.mp4",
      home: "Bills at Rams",
      title: "3rd & 8",
      info: "Buffalo trails by 17 near midfield. There’s 4:04 left in the third.",
      off: "BUF",
      def: "LA",
      down: 3,
      y: 8,
      goal: 51,
      q: 3,
      sec: 244,
      lead: -17,
      gun: 1,
      season: 2024,
      cut: 0.25,
      reveal: 10.35,
      actual: 1,
      detail: "Josh Allen hit Khalil Shakir for a 51-yard touchdown.",
      credit: "2024 NFL · Buffalo Bills",
    },
    {
      live: true,
      key: "aerial",
      file: "clips/aerial.webm",
      home: "Overhead practice",
      title: "Read the backfield",
      info: "No scoreboard here. Watch the spacing behind the line.",
      off: "Practice",
      def: "Defense",
      gun: -1,
      cut: 0.5,
      reveal: 7,
      actual: 0,
      detail: "The offense ran inside. No down or distance was available.",
      credit: "Practice · Jaxon Matthew Willis · Pexels",
    },
    {
      live: true,
      key: "gb",
      file: "clips/qb/gb.mp4",
      home: "Packers vs Eagles",
      title: "2nd & 7",
      info: "Philadelphia has the ball on its own 33, down two early in the third.",
      off: "PHI",
      def: "GB",
      down: 2,
      y: 7,
      goal: 67,
      q: 3,
      sec: 862,
      lead: -2,
      gun: 1,
      season: 2024,
      cut: 0.25,
      reveal: 12.9,
      actual: 1,
      detail: "Jalen Hurts found A.J. Brown for a 67-yard touchdown.",
      credit: "2024 NFL · Philadelphia Eagles",
    },
  ];
  let clip = 0,
    append = false,
    autoFields = [];
  let db,
    results,
    model,
    example,
    file,
    url,
    start = 0,
    round = null,
    phase = "setup",
    rows = [],
    generation = 0,
    editing = new Set(),
    board,
    shape,
    scanning = false,
    searching = false,
    ready = false,
    scanTimer;
  const ids = [
    "offense",
    "defense",
    "down",
    "yards",
    "goal",
    "quarter",
    "clock",
    "os",
    "ds",
    "gun",
    "year",
  ];
  const num = (id) => ($(id).value === "" ? null : Number($(id).value));
  const team = (name) => FilmDuel.identify(name, db.teams);
  const overlay = new DuelOverlay(video, capture, analyze);
  let catalog,
    focused,
    numberBusy = false;
  function roster() {
    const digits = $("digits").value;
    if (!db || !digits || !/^\d{1,2}$/.test(digits)) {
      text(
        "candidates",
        "Pause and enter a jersey number to check both rosters. Automatic reads are experimental.",
      );
      return;
    }
    if (focused?.number && !focused.manualNumber) {
      text(
        "candidates",
        "Unverified number. Check the jersey and type the number to see roster matches.",
      );
      return;
    }
    const a = round || (model && context());
    const year = a?.match?.year || num("year");
    const clubs = [team($("offense").value), team($("defense").value)]
      .map((i) => db.teams[i])
      .filter(Boolean);
    const options = FilmIdentity.candidates(
      catalog,
      year,
      clubs,
      Number(digits),
    );
    text(
      "candidates",
      !catalog
        ? "Roster unavailable."
        : ![2024, 2025].includes(year) || !clubs.length
          ? "Choose the 2024 or 2025 NFL season and teams for roster suggestions."
          : options.length
            ? "Possible " + year + " roster matches · " + options.join(" / ")
            : "No matching number on these rosters.",
    );
  }
  overlay.onFocus = (p) => {
    if (example || !p || p.sky || p.predicted) {
      focused = null;
      show("identity", false);
      return;
    }
    if (focused === p) return;
    focused = p;
    show("identity", true);
    text("selectedTrack", "Track " + p.id);
    $("digits").value = p.manualNumber ?? p.number ?? "";
    roster();
  };
  $("digits").oninput = () => {
    if (focused) {
      focused.manualNumber = $("digits").value || undefined;
      focused.number = focused.lastDigits = undefined;

      overlay.draw();
    }
    roster();
  };
  overlay.onNumber = async (p, c, t) => {
    if (
      numberBusy ||
      scanning ||
      t - (p.checked ?? -1) < 0.24 ||
      p.manualNumber !== undefined
    )
      return;
    p.checked = t;
    const crop = FilmIdentity.crop(c, p);
    if (!crop) return;
    numberBusy = true;
    try {
      const number = await ScoreReader.number(crop);
      if (
        !number ||
        !overlay.tracks.includes(p) ||
        p.manualNumber !== undefined
      )
        return;
      if (FilmIdentity.vote(p, number, t)) {
        if (focused === p) {
          $("digits").value = p.number;
          roster();
        }
      }
    } catch {
    } finally {
      numberBusy = false;
    }
  };
  function participants() {
    const hit = round?.match;
    if (!hit || !results || !["review", "done"].includes(phase)) return;
    const who = FilmIdentity.participants(hit, db, results, catalog);
    if (!who.length) return;
    text(
      "participants",
      "Possible game log · " + hit.date + " · " + who.join(" → "),
    );
    show("participants", true);
  }
  function fault(s = "") {
    text("fault", s);
    show("fault", !!s);
  }
  function score() {
    text(
      "round",
      "Play " +
        pad(phase === "done" ? rows.length : rows.length + 1) +
        (example ? " / " + pad(examples.length) : ""),
    );
    text("mine", rows.filter((r) => r.pick === r.actual).length);
    text(
      "theirs",
      rows.filter((r) => r.pick != null && r.call === r.actual).length,
    );
    $("sequence").replaceChildren(
      ...rows
        .filter((r) => r.pick != null)
        .slice(example ? -examples.length : -5)
        .map((r) => {
          const dot = document.createElement("i");
          dot.className = r.pick === r.actual ? "" : "miss";
          return dot;
        }),
    );
    show("history", rows.length > 0);
    const teams = new Map();
    for (const row of rows) {
      const count = teams.get(row.offense) ?? [0, 0];
      count[row.actual]++;
      teams.set(row.offense, count);
    }
    text(
      "tendencies",
      [...teams]
        .map(
          ([team, [r, d]]) =>
            team +
            " · " +
            r +
            (r === 1 ? " run" : " runs") +
            " / " +
            d +
            (d === 1 ? " dropback" : " dropbacks"),
        )
        .join("     •     "),
    );

    $("rows").replaceChildren(
      ...rows
        .slice()
        .reverse()
        .map((r, i) => {
          const tr = document.createElement("tr");
          [
            pad(rows.length - i) + " · " + r.name,
            r.pick == null ? "—" : label(r.pick),
            label(r.call) + " " + pct(Math.max(r.p, 1 - r.p)),
            label(r.actual),
          ].forEach((v, j) => {
            const cell = tr.insertCell();
            cell.textContent = v;
            if ((j === 1 ? r.pick : j === 2 ? r.call : null) === r.actual)
              cell.className = "hit";
          });
          return tr;
        }),
    );
  }
  function removeInferred() {
    for (const id of autoFields) if (!editing.has(id)) $(id).value = "";
    autoFields = [];
  }
  function context() {
    if (example) {
      const { off, def, down, y, goal, q, sec, lead, gun } = example;
      return {
        o: team(off),
        d: team(def),
        down,
        y,
        goal,
        q,
        sec,
        lead,
        gun,
        season: example.season,
        offense: off,
        time: start,
        clip,
      };
    }
    const name = $("offense").value.trim(),
      opp = $("defense").value.trim(),
      o = team(name),
      d = team(opp);
    const os = num("os"),
      ds = num("ds"),
      str = $("clock").value;
    const sec =
      str && $("clock").validity.valid
        ? Number(str.split(":")[0]) * 60 + Number(str.split(":")[1])
        : null;
    const a = {
      clip,
      o,
      d,
      offense: db.teams[o] || name.toUpperCase(),
      name,
      opponent: db.teams[d] || opp.toUpperCase(),
      time: video.currentTime,
      down: num("down"),
      y: num("yards"),
      goal: num("goal"),
      q: num("quarter"),
      sec,
      os,
      ds,
      lead: os == null || ds == null ? null : os - ds,
      gun: num("gun"),
      season: num("year"),
      goalToGo:
        board?.yards === "goal" &&
        !editing.has("yards") &&
        !editing.has("down"),
    };
    if (a.goalToGo && a.goal) a.y = a.goal;
    const record = model.match(a, results);
    if (record && (!a.goal || a.goal === record.goal)) {
      a.match = record;
      a.down = record.down;
      a.goal = record.goal;
      a.y = record.y;
      a.season = record.year;
    }
    return a;
  }
  function invalid(a) {
    if (!a.offense || !a.opponent)
      return "Enter both teams. Put the team with the ball first.";
    if (a.offense === a.opponent) return "Choose two different teams.";
    if (!$("inputs").checkValidity())
      return "Check the numbers and use mm:ss for the clock.";
    if (a.y && a.goal && a.y > a.goal)
      return "Yards to go can’t exceed yards to the end zone.";
    if (
      rows.some(
        (r) =>
          (r.clip === a.clip && Math.abs(a.time - r.time) < 2.5) ||
          (a.match && a.match.index === r.match?.index),
      )
    )
      return "Already scored. Seek to the next play.";
    if (video.duration - video.currentTime < 0.25)
      return "Move back to a frame before the snap.";
    return "";
  }
  function update() {
    const ok =
      !!model &&
      ready &&
      !searching &&
      !video.seeking &&
      video.paused &&
      phase === "setup";
    let message = "";
    if (!example && ok) {
      const a = context();
      message = invalid(a);
      const names = [db.teams[a.o], db.teams[a.d]].filter(Boolean);
      text(
        "tag",
        a.match
          ? "Possible NFL match"
          : names.length
            ? names.join(" / ") + " · Check possession"
            : a.offense && a.opponent
              ? "Custom matchup"
              : "Who’s playing?",
      );
      text(
        "basis",
        message ||
          (a.match
            ? a.match.date +
              " · " +
              ["", "1st", "2nd", "3rd", "4th"][a.down] +
              " & " +
              a.y +
              " · " +
              a.goal +
              " yd to goal · Check the match."
            : (names.length ? "NFL team adjustments" : "League baseline") +
              (a.down && a.y
                ? " · " + ["", "1st", "2nd", "3rd", "4th"][a.down] + " & " + a.y
                : " · Add down and distance if visible.") +
              (scanning ? " · Reading film…" : "")),
      );
    }
    $("rush").disabled = $("pass").disabled = !ok || !!message || scanning;
    $("seek").disabled =
      $("forward").disabled =
      $("backward").disabled =
        (!!example && phase === "setup") ||
        !ready ||
        phase === "rolling" ||
        phase === "forecast" ||
        searching;
    $("play").disabled = !ready || searching;
    text("play", video.paused ? "▶" : "Ⅱ");
    $("play").setAttribute(
      "aria-label",
      video.paused ? "Play film" : "Pause film",
    );
    show("find", !example && phase === "setup" && ready);
    text("find", searching ? "Stop search" : "Find next setup");
    show("replay", phase === "review" || phase === "done");
    show("more", !example && phase === "done" && video.duration - start >= 5);
    show("showOnly", !example && phase === "setup");
    $("showOnly").disabled = $("rush").disabled;
    show("watch", phase === "forecast");
    show("play", !example || phase !== "setup");
    show("backward", !example);
    show("forward", !example);
    if (phase === "setup" && !video.paused)
      text("hint", "Pause before the snap to lock your call.");
    else if (phase === "setup")
      text("hint", "Pick before the snap. The film plays after you choose.");
  }
  function reset(keepTeams = false) {
    generation++;
    clearTimeout(scanTimer);
    scanning = searching = false;
    editing.clear();
    autoFields = [];
    board = shape = null;
    round = null;
    phase = "setup";
    video.pause();
    fault();
    for (const id of ids)
      if (!keepTeams || !["offense", "defense", "year"].includes(id))
        $(id).value = id === "gun" ? "-1" : "";
    $("extra").open = false;
    show("participants", false);
    show("identity", false);
    focused = null;
    Coverage.clear($("coverageReport"));
    show("result", false);
    show("setup", true);
    show("demo", !!example);
    show("inputs", !example);
    text("stamp", "Pre-snap");
    text(
      "hint",
      "Lock your call to reveal the model’s pick and roll the film.",
    );
    if (example) {
      text("source", example.credit);
      text("tag", example.home);
      text("question", example.title);
      text("situation", example.info);
      text(
        "scan",
        "Tap a marker to follow a player. " +
          (example.season
            ? "Live tracking · Model trained through 2023."
            : example === examples[0]
              ? "The model uses later NFL seasons."
              : "NFL comparison with limited game context."),
      );
    } else {
      text("source", file.name);
      text(
        "scan",
        "Pause before the snap. Only the paused frame goes into the read.",
      );
    }
    score();
    update();
  }
  function load(src, index = 0, at = 0, keep = false) {
    ready = false;
    video.pause();
    video.removeAttribute("poster");
    if (url) {
      URL.revokeObjectURL(url);
      url = null;
    }
    file = src;
    example = src ? null : examples[index];
    overlay.load(example?.live ? null : example?.key);
    if (!keep && (index === 0 || src)) {
      rows = [];
      clip = 0;
    } else clip++;
    start = example ? example.cut : at;
    reset(keep);
    text("timer", "0:00");
    $("seek").value = 0;
    video.playbackRate = 1;
    video.muted = true;
    if (example && !example.live)
      video.poster = "clips/" + example.key + ".jpg";
    video.src = example ? example.file : (url = URL.createObjectURL(src));
    video.load();
  }
  video.onloadeddata = () => {
    if (ready || video.readyState < 2) return;
    if (!Number.isFinite(video.duration) || !video.videoWidth) {
      fault(
        "This file has no seekable video. Try a saved MP4 or WebM recording.",
      );
      return;
    }
    ready = true;
    $("seek").max = video.duration;
    start = Math.min(start, Math.max(0, video.duration - 0.1));
    if (start) video.currentTime = start;
    else scheduleScan();
    text("timer", clock(start));
    $("seek").value = start;
    update();
  };
  video.onerror = () => {
    ready = false;
    generation++;
    update();
    fault(
      "The browser couldn’t play this file. Try an H.264 MP4 or WebM, or reload the sample.",
    );
  };
  function openLocal(f) {
    if (f) load(f, 0, 0, append);
    append = false;
  }
  $("upload").onclick = () => {
    append = false;
    $("local").click();
  };
  $("more").onclick = () => {
    append = true;
    $("local").click();
  };
  $("local").oncancel = () => (append = false);
  $("local").onchange = (e) => {
    openLocal(e.target.files[0]);
    e.target.value = "";
  };
  document.addEventListener("dragover", (e) => e.preventDefault());
  document.addEventListener("drop", (e) => {
    e.preventDefault();
    openLocal(e.dataTransfer.files[0]);
  });
  $("inputs").onsubmit = (e) => e.preventDefault();
  $("inputs").oninput = (e) => {
    const id = e.target.id;
    editing.add(id);
    if (focused) roster();
    if (id !== "gun") removeInferred();
    if (db && (id === "offense" || id === "defense")) {
      const score = id === "offense" ? "os" : "ds";
      if (!editing.has(score))
        $(score).value =
          board?.teamScores[
            db.teams[FilmDuel.identify($(id).value, db?.teams || [])]
          ] ?? "";
    }
    update();
  };
  $("swap").onclick = () => {
    removeInferred();
    for (const [a, b] of [
      ["offense", "defense"],
      ["os", "ds"],
    ]) {
      [$(a).value, $(b).value] = [$(b).value, $(a).value];
      editing.add(a);
      editing.add(b);
    }
    if (focused) roster();
    update();
  };
  function capture(v, width = 1152) {
    const c = document.createElement("canvas"),
      scale = Math.min(1, width / v.videoWidth, 850 / v.videoHeight);
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    c.getContext("2d", { willReadFrequently: true }).drawImage(
      v,
      0,
      0,
      c.width,
      c.height,
    );
    return c;
  }
  async function analyze(c, detailed = true) {
    const w = c.width,
      h = c.height,
      img = c.getContext("2d").getImageData(0, 0, w, h).data;
    const overhead = Overhead.detect(img, w, h);
    if (GameEngine.overhead(overhead, w, h)) {
      const look = GameEngine.formation({
        sky: true,
        points: overhead.map((b) => ({
          x: (b.cx * 1000) / w,
          y: (b.cy * 1000) / h,
          side: b.upper ? 0 : 1,
        })),
      });
      return {
        boxes: overhead,
        sky: true,
        n: overhead.length,
        gun: look === "Shotgun look" ? 1 : -1,
      };
    }
    const field = Vision.terrain(img, w, h, detailed);
    if (!field) return null;
    const extra = [];
    if (detailed && !field.snow && w >= 900 && h > 0.45 * w) {
      // Offset a second pass at a smaller scale to separate stacked backs.
      const side = Math.round(w * 0.26);
      for (const band of [0.08, 0.26])
        for (let j = 0; j < 7; j++)
          extra.push([
            Math.round((j * (w - side)) / 6),
            Math.round(h * band),
            side,
            false,
          ]);
    }
    const bitmap = await createImageBitmap(c);
    const worker = new Worker("detector.js?v=4");
    try {
      const boxes = await new Promise((resolve, reject) => {
        worker.onerror = reject;
        worker.onmessage = ({ data }) =>
          data.error ? reject(Error(data.error)) : resolve(data.boxes);
        worker.postMessage({ frame: bitmap, tiles: field.tiles, extra }, [
          bitmap,
        ]);
        setTimeout(() => reject(Error("Detector timeout")), 13000);
      });
      const heads = Vision.heads(
        Vision.onField(boxes, img, w, h, field, true),
        true,
      ).map((b) => FilmIdentity.refine(b, img, w, h, field));
      return {
        boxes: heads,
        ...Vision.formation(
          heads.map((p) => ({ ...p, x: p.cx, y: p.cy })),
          w,
        ),
      };
    } finally {
      worker.terminate();
    }
  }
  function scheduleScan() {
    if (
      example ||
      !ready ||
      !video.paused ||
      phase !== "setup" ||
      !model ||
      searching
    )
      return;
    const token = ++generation;
    clearTimeout(scanTimer);
    scanning = true;
    update();
    text("scan", "Reading the scoreboard and formation on this frame…");
    scanTimer = setTimeout(async () => {
      if (token !== generation || video.seeking) return;
      let c;
      try {
        c = capture(video);
      } catch {
        scanning = false;
        text(
          "scan",
          "Couldn’t read this frame. Enter the game situation manually.",
        );
        update();
        return;
      }
      const [read, view] = await Promise.allSettled([
        Promise.race([
          Promise.resolve().then(() => ScoreReader.read(ScoreReader.bands(c))),
          new Promise((_, reject) => setTimeout(reject, 15000)),
        ]),
        analyze(c).then((read) => {
          if (token === generation) overlay.seed(c, read);
          return read;
        }),
      ]);
      if (token !== generation) return;
      board = Scout.parse(read.value || "", db.teams);
      const inferredScores = FilmIdentity.resolve(board, db, results);
      if (inferredScores && !Object.keys(board.teamScores).length)
        board.teamScores = inferredScores;
      shape = view.value;
      const put = (id, v) => {
        if (!editing.has(id)) $(id).value = v ?? "";
      };
      const codes = Object.keys(board.teamScores);
      if (codes.length === 2) {
        if (!$("offense").value && !$("defense").value) {
          put("offense", codes[0]);
          put("defense", codes[1]);
        }
      }
      put("down", board.down || "");
      put("yards", board.yards === "goal" ? "" : board.yards || "");
      put("gun", shape?.gun ?? -1);
      put("quarter", board.q || "");
      put("clock", board.sec == null ? "" : clock(board.sec));
      put("os", board.teamScores[db.teams[team($("offense").value)]]);
      put("ds", board.teamScores[db.teams[team($("defense").value)]]);
      if (codes.length === 2 && !editing.size && results) {
        const a = context();
        if (
          !a.match &&
          model.match({ ...a, o: a.d, d: a.o, os: a.ds, ds: a.os }, results)
        ) {
          for (const [x, y] of [
            ["offense", "defense"],
            ["os", "ds"],
          ])
            [$(x).value, $(y).value] = [$(y).value, $(x).value];
        }
      }
      const inferred = context().match;
      autoFields = [];
      if (inferred)
        autoFields = ["down", "yards", "goal"].filter((id) => !$(id).value);
      if (inferred) {
        put("down", inferred.down);
        put("yards", inferred.y);
        put("goal", inferred.goal);
      }
      scanning = false;
      if (focused) roster();
      const found = [
        shape?.n ? shape.n + " possible players" : "No clear formation",
        shape?.gun === 1 ? "possible shotgun" : "",
        board.down
          ? ["", "1st", "2nd", "3rd", "4th"][board.down] + " & " + board.yards
          : "down unreadable",
        board.q ? "Q" + board.q : "",
        board.sec == null ? "" : clock(board.sec),
        ...codes.map((t) => t + " " + board.teamScores[t]),
      ].filter(Boolean);
      text(
        "scan",
        found.join(" · ") + ". Check the read. Tap a helmet to follow it.",
      );
      update();
    }, 240);
  }
  function jump(t) {
    if (!ready || searching) return;
    video.pause();
    video.currentTime = Math.min(video.duration, Math.max(0, t));
  }
  $("seek").oninput = (e) => jump(+e.target.value);
  $("backward").onclick = () => jump(video.currentTime - 0.25);
  $("forward").onclick = () => jump(video.currentTime + 0.25);
  function play() {
    video.play().catch((e) => {
      if (e.name !== "AbortError") {
        fault("Playback paused. Press play to continue.");
        update();
      }
    });
  }
  $("play").onclick = () => {
    if (example && phase === "setup") {
      text("hint", "Choose Run or Dropback first to play the snap.");
      return;
    }
    if (phase === "forecast") {
      $("watch").click();
      return;
    }
    if (!video.paused) video.pause();
    else play();
  };
  video.onseeking = () => {
    if (phase === "setup" && !example && !searching) {
      generation++;
      scanning = false;
      clearTimeout(scanTimer);
      for (const id of [
        "down",
        "yards",
        "goal",
        "quarter",
        "clock",
        "os",
        "ds",
        "gun",
      ])
        if (!editing.has(id)) $(id).value = id === "gun" ? "-1" : "";
      board = null;
      autoFields = [];
    }
    update();
  };
  video.onseeked = () => {
    if (example?.live && phase === "setup" && video.readyState >= 2)
      overlay.rescan(capture(video), video.currentTime);
    scheduleScan();
    update();
  };
  video.onplay = () => {
    generation++;
    scanning = false;
    clearTimeout(scanTimer);
    text("stamp", phase === "setup" ? "Find a snap" : "Play in motion");
    if (phase === "setup")
      text("scan", "Pause on a wide shot before the snap to read that frame.");
    update();
  };
  video.onpause = () => {
    text(
      "stamp",
      phase === "setup" ? "Pre-snap" : phase === "done" ? "Result" : "Paused",
    );
    scheduleScan();
    update();
  };
  video.ontimeupdate = () => {
    text("timer", clock(video.currentTime));
    $("seek").value = video.currentTime;
    if (phase === "rolling" && video.currentTime >= stopAt) finish();
  };
  video.onended = () => {
    if (phase === "rolling") finish();
  };
  let stopAt = 0;
  function choose(pick) {
    if (
      phase !== "setup" ||
      $("rush").disabled ||
      video.seeking ||
      !video.paused
    )
      return;
    const a = context();
    if (!example && invalid(a)) return;
    start = video.currentTime;
    overlay.freeze();
    const estimate = model.quote(a, rows);
    round = {
      ...estimate,
      clip,
      time: start,
      offense: a.offense,
      down: a.down,
      name: example ? example.off : a.name,
      pick,
      match: a.match,
    };
    const { p, call, area, count, year } = round;
    phase = pick === null ? "forecast" : "rolling";
    show("setup", false);
    show("result", true);
    show("review", false);
    show("graded", false);
    text(
      "picked",
      pick === null
        ? "Prediction only · Unscored"
        : "You picked " + label(pick),
    );
    text("prediction", "Model · " + label(call));
    const pass = Math.round(p * 100);
    $("meter").firstElementChild.style.width = 100 - pass + "%";
    text("runPct", "Run " + (100 - pass) + "%");
    text("dropPct", "Dropback " + pass + "%");
    text(
      "reason",
      [
        "NFL data through " + year,
        round.complete ? "full situation" : "missing details averaged",
        a.gun === 1
          ? "shotgun"
          : a.gun === 0
            ? "under center"
            : "QB alignment unknown",
        count
          ? count +
            " earlier " +
            a.offense +
            " " +
            (count === 1 ? "play" : "plays")
          : "",
      ]
        .filter(Boolean)
        .join(" · "),
    );
    text(
      "direction",
      area
        ? "Likely area · " +
            area +
            " (" +
            pct(round.areaRate) +
            " of mapped " +
            (call ? "passes" : "runs") +
            ")"
        : "",
    );
    stopAt = Math.min(video.duration, example ? example.reveal : start + 8);
    text(
      "shift",
      "Dropback estimate · League " +
        pct(round.league) +
        " → Matchup " +
        pct(round.initial) +
        (count ? " → This game " + pct(p) : ""),
    );
    show("shift", round.league !== round.initial || !!count);
    update();
    if (pick !== null) play();
  }
  $("showOnly").onclick = () => choose(null);
  $("watch").onclick = () => {
    phase = "rolling";
    update();
    play();
  };
  $("rush").onclick = () => choose(0);
  $("pass").onclick = () => choose(1);
  function finish() {
    if (phase !== "rolling") return;
    phase = "review";
    video.pause();
    update();
    if (example) grade(example.actual);
    else {
      participants();
      const match = round.match;
      text(
        "verify",
        match
          ? "Game log suggests " +
              label(db.snaps[match.index][11]) +
              ". Confirm the result."
          : "What happened on film?",
      );
      show("review", true);
      text(
        "scan",
        "Watch longer with ▶ if needed. Sacks and scrambles count as dropbacks.",
      );
    }
  }
  $("replay").onclick = () => {
    if (!round) return;
    video.currentTime = start;
    play();
  };
  function grade(actual) {
    if (phase !== "review") return;
    video.pause();
    phase = "done";
    rows.push({ ...round, actual });
    score();
    show("review", false);
    show("graded", true);
    const you = round.pick === actual,
      cpu = round.call === actual;
    text(
      "outcome",
      label(actual) +
        " · " +
        (round.pick === null
          ? "Unscored"
          : you === cpu
            ? you
              ? "Both correct"
              : "Both missed"
            : you
              ? "Your point"
              : "Model point"),
    );
    const summary =
      example === examples.at(-1)
        ? " Final score · You " +
          $("mine").textContent +
          " / Model " +
          $("theirs").textContent +
          "."
        : "";
    text(
      "breakdown",
      example
        ? example.detail + summary
        : "Recorded at " + clock(start) + " for " + round.name + ".",
    );
    text(
      "next",
      example
        ? example === examples.at(-1)
          ? "Play again ↺"
          : "Next snap →"
        : video.duration - start < 5
          ? "Add next clip"
          : "Next snap →",
    );
    if (example?.season) {
      Coverage.switchSide($("coverageReport"), example.key);
    } else if (!example && actual === 1 && round.match) {
      Coverage.report($("coverageReport"), db, round.match.index);
    }
    show("correct", !example);
    text("stamp", "Result");
    update();
  }
  $("actualRun").onclick = () => grade(0);
  $("actualPass").onclick = () => grade(1);
  $("correct").onclick = () => {
    if (phase === "done" && !example) {
      rows.pop();
      score();
      phase = "review";
      Coverage.clear($("coverageReport"));
      show("graded", false);
      show("review", true);
      update();
    }
  };
  function advance() {
    if (example) {
      load(null, (examples.indexOf(example) + 1) % examples.length);
      return;
    }
    if (phase === "done" && video.duration - start < 5) {
      append = true;
      $("local").click();
      return;
    }
    const t = Math.min(
      Math.max(start + 3, video.currentTime),
      Math.max(0, video.duration - 1),
    );
    reset(true);
    if (video.duration > t + 3) find(t);
    else jump(t);
  }
  $("next").onclick = advance;
  $("skip").onclick = () => {
    if (phase === "review") advance();
  };
  // Probe a separate, muted decoder. The forecast never sees the search frames.
  async function find(from) {
    if (searching) {
      generation++;
      searching = false;
      scheduleScan();
      update();
      return;
    }
    if (!file || phase !== "setup") return;
    video.pause();
    searching = true;
    scanning = false;
    update();
    const token = ++generation,
      probe = document.createElement("video");
    probe.muted = true;
    probe.playsInline = true;
    const wait = (event) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error("Seek timeout")), 6000);
        probe["on" + event] = () => {
          clearTimeout(timer);
          resolve();
        };
        probe.onerror = reject;
      });
    let chosen = null;
    try {
      const init = wait("loadeddata");
      probe.preload = "auto";
      probe.src = url;
      await init;
      let last = null,
        steady = 0;
      for (
        let t = from;
        t < Math.min(video.duration - 0.3, from + 75);
        t += 0.55
      ) {
        if (token !== generation) return;
        text("scan", "Looking for a settled formation near " + clock(t) + "…");
        const moved = wait("seeked");
        probe.currentTime = t;
        await moved;
        if (token !== generation) return;
        const c = capture(probe, 128),
          pixels = c
            .getContext("2d")
            .getImageData(0, 0, c.width, c.height).data;
        let turf = 0,
          change = 0,
          texture = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          const g = pixels[i + 1];
          if (g > 40 && g > pixels[i] * 0.97 && g > pixels[i + 2] + 10) turf++;
          if (last && Math.abs(g - last[i + 1]) > 22) change++;
          if (Math.abs(g - pixels[i + 5]) > 24) texture++;
        }
        const n = pixels.length / 4;
        steady =
          last && turf / n > 0.32 && change / n < 0.095 && texture / n > 0.035
            ? steady + 1
            : 0;
        last = pixels;
        if (steady >= 2) {
          chosen = t - 0.55;
          break;
        }
      }
    } catch {
    } finally {
      probe.removeAttribute("src");
      probe.load();
      if (token === generation) {
        searching = false;
        update();
        jump(chosen ?? Math.min(from, video.duration - 0.3));
      }
    }
  }
  $("find").onclick = () => find(video.currentTime + 1);
  const get = async (name) => {
    const res = await fetch(name + ".json");
    if (!res.ok) throw Error(name);
    return res.json();
  };
  get("identities")
    .then((data) => {
      catalog = data;
      if (focused) roster();
      participants();
    })
    .catch(() => {});
  get("snaps")
    .then((data) => {
      db = data;
      model = FilmDuel.build(db);
      FilmDuel.clubs.forEach((c, i) =>
        $("clubs").append(new Option(c, db.teams[i])),
      );
      scheduleScan();
      update();
    })
    .catch(() =>
      fault("NFL history couldn’t load. Check your connection and reload."),
    );
  get("results")
    .then((r) => {
      results = r;
      if (!example && ready && !scanning && !editing.size) scheduleScan();
      update();
    })
    .catch(() => {});
  if (window.parent !== window && location.search === "?tracker") {
    const host = window.parent;
    window.addEventListener("message", function receive(e) {
      if (
        e.source !== host ||
        e.origin !== location.origin ||
        e.data?.type !== "duel-film" ||
        !(e.data.file instanceof File)
      )
        return;
      window.removeEventListener("message", receive);
      load(e.data.file, 0, e.data.at);
    });
    host.postMessage("duel-ready", location.origin);
    document.querySelector("header").hidden = true;
  } else load(null);
})();
