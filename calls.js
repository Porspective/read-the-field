"use strict";
// All earlier SMU third downs in the sample game, excluding penalties with no play.
// Source: SMU game book linked below the video. No outcome from the featured snap.
const FilmRead = (function () {
  const byId = (id) => document.getElementById(id);
  const example = [
    ["Q1 14:00", 7, "Short right"],
    ["Q1 1:29", 24, "Short right"],
    ["Q2 10:59", 6, "Short right"],
    ["Q2 5:17", 7, "Short middle"],
    ["Q2 0:55", 1, "Run middle"],
    ["Q3 9:15", 4, "Short left"],
    ["Q3 7:19", 8, "Short right"],
    ["Q3 4:30", 6, "Short right"],
    ["Q3 3:34", 7, "Short middle"],
    ["Q3 1:35", 7, "Run middle"],
    ["Q4 13:18", 2, "Run right"],
  ];
  const table = byId("filmExamples");
  function row(parent, cells, match = false) {
    const line = document.createElement("div");
    line.className = "snapline";
    if (match) line.classList.add("similar");
    for (const v of cells) {
      const text = document.createElement("span");
      text.textContent = v;
      line.append(text);
    }
    parent.append(line);
  }
  const near = example.filter(([, y]) => Math.abs(y - 6) <= 2);
  const passes = near.filter((r) => !r[2].startsWith("Run"));
  // Decide from the rows above before comparing with the known result.
  const passMajority = passes.length > near.length / 2;
  const candidates = near.filter(
    (r) => r[2].startsWith("Run") !== passMajority,
  );
  const counts = new Map();
  for (const [, , area] of candidates)
    counts.set(area, (counts.get(area) || 0) + 1);
  const [target, votes] = Array.from(counts).sort((a, b) => b[1] - a[1])[0];
  const predicted = (passMajority ? "Pass · " : "") + target;
  const evidence =
    candidates.length +
    " of " +
    near.length +
    " similar plays were " +
    (passMajority ? "passes" : "runs") +
    ". " +
    votes +
    " of " +
    candidates.length +
    " went " +
    target.toLowerCase() +
    ".";
  byId("filmRead").textContent = predicted + " · " + evidence;
  byId("filmSide").textContent =
    "Small sample from this game only. The shaded area follows manually marked field landmarks. The result comes from the game log.";
  for (const [t, y, c] of example)
    row(table, [t, "3rd & " + y, c], Math.abs(y - 6) <= 2);
  const events = [
    [0, "Pre-snap"],
    [0.8, "Snap"],
    [2.73, "Release"],
    [3.4, "Result"],
  ];
  const ord = ["", "1st", "2nd", "3rd", "4th"];
  const clock = (t) =>
    Math.floor(t / 60) +
    ":" +
    String(Math.floor(t % 60)).padStart(2, "0") +
    "." +
    (Math.floor((t + 0.00001) * 10) % 10);
  const scout = byId("scout"),
    panel = byId("nflPanel"),
    rail = byId("events");
  let sample = false,
    live = false,
    shown = true,
    custom = false,
    clip = "",
    pins = [],
    active = null,
    last = "",
    history = [],
    persist = true;
  const key = "rtf.video.calls.v2";
  function load(k) {
    try {
      const a = JSON.parse(localStorage.getItem(k) || "[]");
      return Array.isArray(a)
        ? a.filter((r) => r && typeof r.team === "string")
        : [];
    } catch {
      persist = false;
      return [];
    }
  }
  const legacy = load("rtf.calls.v1");
  history = load(key);
  function save() {
    if (persist)
      try {
        localStorage.setItem(key, JSON.stringify(history));
      } catch {
        persist = false;
      }
  }
  function hide() {
    last = "";
    clip = "";
    pins = [];
    active = null;
    sample = live = false;
    byId("readDeck").hidden = scout.hidden = true;
    scout.open = false;
    byId("spoiler").hidden = true;
  }
  async function open(file, feed = false) {
    const id = session;
    let fileKey = "";
    if (file) {
      // Link notes and game paths by a sampled local fingerprint. No video is saved.
      try {
        const bytes = await new Blob([
          String(file.size),
          file.slice(0, 65536),
          file.slice(-65536),
        ]).arrayBuffer();
        const hash = new Uint8Array(
          await crypto.subtle.digest("SHA-256", bytes),
        );
        fileKey = Array.from(hash, (x) => x.toString(16).padStart(2, "0")).join(
          "",
        );
      } catch {
        fileKey = "session-" + Date.now();
      }
    }
    if (id !== session) return;
    sample = !file && !feed;
    byId("localBoard").reset();
    setLook(-1);
    byId("shapeHint").hidden = true;
    dirty = false;
    byId("quickOpen").hidden = sample;
    choose(!sample && FilmLibrary.current?.key !== "buffalo");
    live = feed;
    shown = true;
    clip = feed ? "live-" + Date.now() : fileKey;
    GameRoom.open(clip, feed);
    pins = clip
      ? history.filter((r) => r.clip === clip).sort((a, b) => a.t - b.t)
      : [];
    byId("overlayToggle").setAttribute("aria-pressed", "true");
    byId("overlayToggle").textContent = "Hide read";
    byId("readDeck").hidden = scout.hidden = false;
    scout.open = false;
    byId("callNote").textContent =
      "Pin before the snap. Mark the result when it happens. Play notes and automatic game logs stay on this device.";
    rebuild();
  }
  function rebuild() {
    last = "";
    rail.replaceChildren();
    function add(t, label, title) {
      const b = document.createElement("button");
      b.textContent = label;
      b.title = title;
      b.dataset.at = t;
      b.disabled = live;
      b.onclick = async () => {
        if (await move(t)) note(title);
      };
      rail.append(b);
    }
    if (sample)
      for (const [t, label] of events)
        add(t, label, label + " · " + t.toFixed(2) + " s");
    else
      for (const r of pins) {
        add(r.t, clock(r.t) + " " + r.team, r.label + " · " + r.detail);
        if (r.actual) add(r.end, "Result", r.team + " · " + r.actual);
      }
    rail.hidden = !rail.childElementCount;
  }
  let dirty = false,
    look = -1;
  function setLook(v) {
    look = v;
    for (const b of byId("quickLook").children)
      b.setAttribute("aria-pressed", +b.dataset.look === look);
  }
  function teamRead() {
    const team = byId("callName").value.trim().toUpperCase(),
      down = +byId("callDown").value,
      yards = +byId("callYards").value;
    const all = legacy
      .concat(
        history.filter(
          (r) => r.mine && r.actual && (r.clip !== clip || r.end < stamp),
        ),
      )
      .filter((r) => team && r.team === team);
    const same = all.filter(
      (r) =>
        r.down === down &&
        Forecast.band(r.yards) === Forecast.band(yards) &&
        (look === -1 || r.look === look),
    );
    const n = same.length,
      passed = same.filter((r) => (r.kind || r.actual) === "Dropback").length;
    const stat = FilmModel.tendency(down, yards, look);
    const valid = byId("localBoard").checkValidity();
    // Use a modest league prior. Unnamed reads don't pool unrelated teams.
    const p = stat
      ? (passed + 8 * stat.p) / (n + 8)
      : n >= 3
        ? passed / n
        : null;
    const pick =
      p === null
        ? "No estimate"
        : p === 0.5
          ? "Even split"
          : p > 0.5
            ? "Dropback"
            : "Run";
    const pct = Math.max(1, Math.min(99, Math.round(100 * p)));
    const detail =
      pick === "Even split"
        ? "Even split"
        : (p >= 0.5 ? pct : 100 - pct) + "% " + pick.toLowerCase();
    byId("balance").hidden = p === null || !valid;
    byId("balance").firstElementChild.style.width = pct + "%";
    byId("localPick").textContent = !valid
      ? "Enter 1–99 yards."
      : p === null
        ? "Waiting for play history…"
        : "Run " + (100 - pct) + "% · Dropback " + pct + "%";
    byId("support").textContent = !valid
      ? ""
      : (stat
          ? stat.n.toLocaleString("en-US") + " similar NFL snaps · 2023–25"
          : "NFL data unavailable") +
        (n
          ? " · " +
            team +
            " logged " +
            passed +
            (passed === 1 ? " dropback in " : " dropbacks in ") +
            n +
            (n === 1 ? " similar play." : " similar plays.")
          : "") +
        (n && stat ? " The NFL rate counts as eight plays." : "") +
        (stat && stat.n < 100 ? " Small sample." : "");
    const table = byId("myCalls");
    table.replaceChildren();
    for (const r of all.slice(-8).reverse())
      row(
        table,
        [r.team, ord[r.down] + " & " + r.yards, r.actual || r.kind],
        same.includes(r),
      );
    byId("lastCalls").textContent = "Recent calls · " + all.length + " logged";
    if (!valid || p === null) return null;
    return {
      team: team || "Quick read",
      down,
      yards,
      look,
      pick,
      detail,
      label: team || "Quick read",
      mine: !!team,
      quick: true,
    };
  }
  function choose(mine) {
    custom = mine;
    panel.hidden = mine;
    byId("localBoard").hidden = !mine;
    byId("league").setAttribute("aria-pressed", !mine);
    byId("personal").setAttribute("aria-pressed", mine);
    if (mine) {
      teamRead();
      return;
    }
  }
  scout.ontoggle = () => {
    if (scout.open && !sample && ready) {
      if (!stream && mode !== "idle")
        pause("Choose the situation at this frame.");
      const cue = AutoFilm.situation();
      if (!dirty && cue?.down && Number.isInteger(cue.yards)) {
        byId("callDown").value = cue.down;
        byId("callYards").value = cue.yards;
      }
      if (!dirty) {
        const shape = formationAt();
        setLook(shape.gun);
        const hint = byId("shapeHint");
        hint.hidden = false;
        hint.textContent =
          (shape.gun === 1
            ? "Possible shotgun from " +
              shape.n +
              " tracks. Verify before pinning."
            : "Alignment unclear. Choose it if visible.") +
          (!cue?.down ? " Enter down and distance." : "");
      }
      choose(custom);
      scout.scrollIntoView({ block: "nearest" });
    }
  };
  byId("quickOpen").onclick = () => {
    if (!stream && mode !== "idle") pause();
    choose(FilmLibrary.current?.key !== "buffalo" && !FilmModel.matched);
    scout.open = true;
    scout.scrollIntoView({ block: "nearest" });
  };
  byId("localBoard").oninput = () => {
    dirty = true;
    teamRead();
  };
  for (const b of byId("quickLook").children)
    b.onclick = () => {
      dirty = true;
      byId("shapeHint").hidden = true;
      setLook(+b.dataset.look);
      teamRead();
    };
  byId("localBoard").onsubmit = (e) => e.preventDefault();
  byId("league").onclick = () => choose(false);
  byId("personal").onclick = () => choose(true);
  function commit(message) {
    save();
    rebuild();
    scout.open = false;
    draw();
    byId("callNote").textContent = message;
    note(message + (persist ? "" : " Storage unavailable. This session only."));
  }
  byId("pin").onclick = () => {
    if (!ready || sample || v.seeking) return;
    if (!stream && v.duration - stamp < 0.06) {
      byId("callNote").textContent = "Move before the snap to pin your read.";
      return;
    }
    if (!stream) pause();
    const cue = custom ? teamRead() : FilmModel.readForFilm();
    if (!cue || !cue.team || (custom && !byId("localBoard").reportValidity())) {
      byId("callNote").textContent =
        "Check the team and situation, then wait for the read to load.";
      return;
    }
    if (
      pins.some(
        (r) => Math.abs(r.t - stamp) < 0.05 || (r.t < stamp && r.end >= stamp),
      )
    ) {
      byId("callNote").textContent =
        "That moment is already marked. Move past its result or undo the existing read.";
      return;
    }
    const pin = { ...cue, clip, t: stamp };
    pins.push(pin);
    pins.sort((a, b) => a.t - b.t);
    history.push(pin);
    shown = true;
    byId("overlayToggle").setAttribute("aria-pressed", "true");
    byId("overlayToggle").textContent = "Hide read";
    commit(
      "Prediction pinned at " +
        clock(stamp) +
        ". Mark the actual call as it happens.",
    );
    byId("view").scrollIntoView({ block: "nearest" });
  };
  function verdict(kind) {
    if (!active || active.actual || stamp - active.t < 0.05 || v.seeking)
      return;
    active.end = stamp;
    active.actual = kind;
    dirty = false;
    commit(
      "Result marked at " + clock(stamp) + ". Set up the next play when ready.",
    );
  }
  byId("wasRun").onclick = () => verdict("Run");
  byId("wasPass").onclick = () => verdict("Dropback");
  byId("undoCue").onclick = () => {
    if (!active) return;
    if (active.actual) {
      delete active.actual;
      delete active.end;
      commit("Result removed.");
      return;
    }
    history = history.filter((r) => r !== active);
    pins = pins.filter((r) => r !== active);
    commit("Prediction removed.");
  };
  byId("overlayToggle").onclick = () => {
    shown = !shown;
    byId("overlayToggle").setAttribute("aria-pressed", shown);
    byId("overlayToggle").textContent = shown ? "Hide read" : "Show read";
    draw();
  };
  // The shaded region is a broad, manually registered field area, not a player trajectory.
  // Keyframes follow the far goal-line landmark as the camera pans.
  const landmarks = [
    [0, 464, 146],
    [0.8, 458, 135],
    [1.5, 445, 140],
    [2.4, 421, 151],
    [2.8, 450, 160],
    [3.1, 451, 166],
    [3.4, 474, 181],
    [3.8, 521, 204],
    [4.1, 557, 225],
    [4.5, 608, 236],
  ];
  function field() {
    if (
      !sample ||
      target !== "Short right" ||
      !shown ||
      inking ||
      comparing ||
      follow ||
      byId("solo").checked
    )
      return;
    const i = Math.max(1, landmarks.findLastIndex((p) => p[0] <= stamp) + 1);
    const [a, x, y] = landmarks[i - 1],
      [b, u, w] = landmarks[i] || [a + 1, x, y];
    const f = (stamp - a) / (b - a),
      cx = x + (u - x) * f,
      cy = y + (w - y) * f;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    ctx.moveTo(-156, 1);
    ctx.lineTo(70, 1);
    ctx.lineTo(93, 46);
    ctx.lineTo(-198, 46);
    ctx.closePath();
    const hit = stamp >= 3.4;
    ctx.fillStyle = hit ? "#65ecff38" : "#daff5936";
    ctx.fill();
    ctx.strokeStyle = hit ? "#65ecff" : "#daff59";
    ctx.lineWidth = 2.8;
    if (!hit) ctx.setLineDash([10, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (stamp < 1.5) {
      ctx.beginPath();
      ctx.moveTo(-109, 25);
      ctx.lineTo(-180, -36);
      ctx.lineTo(-215, -36);
      ctx.stroke();
      ctx.fillStyle = "#daff59";
      ctx.fillRect(-330, -54, 153, 34);
      ctx.fillStyle = "#0a1c1f";
      ctx.font = "bold 20px Arial";
      ctx.fillText(target.toUpperCase(), -322, -30, 140);
    }
    ctx.restore();
  }
  function bug(top, bottom, actual, upper = false) {
    if (!shown || inking) return;
    ctx.save();
    const scale = Math.min(
      view.width / 340,
      view.height / 158,
      Math.max(0.6, view.width / Math.max(1, view.clientWidth)),
    );
    const compact = view.width / scale < 580;
    const h = compact ? 38 : 55;
    ctx.scale(scale, scale);
    ctx.translate(
      compact ? 7 : 14,
      upper ? (compact ? 6 : 13) : view.height / scale - h - (compact ? 6 : 13),
    );
    ctx.font = "700 " + (compact ? 14 : 21) + "px Arial";
    const width = Math.min(
      view.width / scale - 16,
      Math.max(ctx.measureText(bottom).width + 24, compact ? 151 : 212),
    );
    ctx.fillStyle = "rgba(9,12,17,.92)";
    ctx.fillRect(0, 0, width, h);
    const c = actual ? "#8fe6ed" : "#ff854c";
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 4, h);
    ctx.fillStyle = "white";
    ctx.fillText(bottom, 12, h - (compact ? 6 : 8), width - 21);
    ctx.fillStyle = c;
    ctx.font = "bold " + (compact ? 10 : 12) + "px monospace";
    ctx.fillText(top, 12, compact ? 13 : 19, width - 20);
    ctx.restore();
  }
  function sync() {
    if (!ready || endedFeed) return;
    const spot = sample
      ? events.findLastIndex(([t]) => stamp + 0.001 >= t)
      : -1;
    active = pins.findLast((p) => p.t <= stamp + 0.001);
    if (active?.actual && stamp - active.end > 5) active = null;
    const result = sample
      ? spot === 3
      : !!active?.actual && stamp + 0.001 >= active.end;
    const c = FilmLibrary.current;
    const reveal = FilmLibrary.sync(active);
    const featured = c?.key === "buffalo" && !active;
    const auto =
      !active && !sample && !FilmLibrary.paused
        ? GameRoom.detail() || AutoFilm.detail()
        : null;
    let title, desc;
    if (sample) {
      const label = ["PRE-SNAP", "SNAP", "RELEASE", "RESULT"][spot];
      bug(
        label + "  /  SMU  3RD & 6",
        result ? "TD · Short right" : predicted,
        result,
      );
      title = result
        ? (target === "Short right" ? "Matched" : "Missed") +
          " · 6-yard touchdown"
        : spot === 2
          ? "Ball released"
          : spot === 1
            ? "Prediction locked"
            : "SMU · 3rd & 6";
      desc = result
        ? "Jennings to Knight, short right."
        : spot === 2
          ? "Watch the far corner of the end zone."
          : evidence;
      byId("spoiler").hidden = !result;
    } else if (active) {
      const r = active;
      const heading =
        r.team + "  " + ord[r.down].toUpperCase() + " & " + r.yards;
      const guess = r.pick;
      const hit = r.pick === r.actual;
      const scored = ["Run", "Dropback"].includes(r.pick);
      bug(
        (result ? "RESULT" : "READ") + " / " + heading,
        result
          ? r.actual + (scored ? (hit ? " · Hit" : " · Miss") : "")
          : r.mine && !r.quick
            ? guess
            : r.detail,
        result,
      );
      title = r.label + " · " + ord[r.down] + " & " + r.yards;
      desc =
        (result ? "Actual " + r.actual + " · " : "") +
        (r.mine && !r.quick ? guess + " · " : "") +
        r.detail;
    } else {
      if (featured) {
        const r = FilmModel.buffalo;
        title = "BUF · 4th & 1 · CHI 14";
        desc = reveal
          ? "Run left · 14-yard touchdown" +
            (r
              ? (r.pick === "Run" ? " · Correct call" : " · Missed call") +
                (r.area
                  ? r.area === "Run left"
                    ? " and direction"
                    : ", missed direction"
                  : "")
              : "")
          : r
            ? r.detail + " · Based on 2023–25 snaps"
            : FilmModel.failed
              ? "NFL history unavailable. You can still track this play."
              : "Loading NFL history…";
        bug(
          reveal ? "RESULT / BUF" : "BUF 4TH & 1  /  Q1 10:02",
          reveal
            ? "Singletary · TD"
            : r
              ? r.detail.split(" · ").at(-1).toUpperCase()
              : "Ball on CHI 14",
          reveal,
          true,
        );
      } else if (FilmLibrary.paused) {
        title = c.name;
        desc = c.overhead
          ? c.key === "wide"
            ? "Watch the left receiver break inside."
            : "Follow the handoff behind the line."
          : c.key === "ucf"
            ? "Watch the far side of the field."
            : "Falcons minicamp · 2018";
      } else if (auto) {
        title = auto.title;
        desc = auto.desc;
        if (auto.body)
          bug(
            auto.badge,
            auto.body,
            !!auto.result,
            auto.badge !== "EST. ALIGNMENT",
          );
      } else {
        title = "Predict this play";
        desc =
          pins.length && !live
            ? "Pick a timestamp to review or predict the next play."
            : "Enter the down and distance for a quick read.";
      }
    }
    const canLog = active && stamp - active.t >= 0.05 && !active.actual;
    const state = [
      title,
      desc,
      spot,
      active?.t,
      result,
      !!canLog,
      active?.actual,
    ].join("|");
    if (last === state) return;
    last = state;
    byId("cueTitle").textContent = title;
    byId("cueDetail").textContent = desc;
    byId("overlayToggle").hidden =
      !featured && !sample && !active && !auto?.body;
    byId("verdict").hidden = !active;
    for (const id of ["wasRun", "wasPass"]) {
      byId(id).disabled = !canLog;
      byId(id).hidden = !!active?.actual;
    }
    byId("verdict").querySelector("b").textContent = active?.actual
      ? "Result saved"
      : "Actual call";
    byId("undoCue").textContent = active?.actual ? "Undo result" : "Remove pin";
    const mark = sample ? events[spot][0] : result ? active.end : active?.t;
    for (const b of rail.children)
      b.setAttribute(
        "aria-current",
        Number(b.dataset.at) === mark ? "step" : "false",
      );
  }
  function pinNFL() {
    choose(false);
    byId("pin").click();
  }
  return {
    field,
    sync,
    hide,
    open,
    pinNFL,
    refreshQuick: () => {
      if (custom) teamRead();
    },
  };
})();
