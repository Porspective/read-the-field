"use strict";
(() => {
  const $ = (id) => document.getElementById(id),
    set = (id, v) => ($(id).textContent = v),
    show = (id, v) => ($(id).hidden = !v),
    press = (id, v) => $(id).setAttribute("aria-pressed", String(v));
  const { rules, clips, spots } = DefenseData,
    { names, basic } = Coverage;
  const video = $("film"),
    reduced = matchMedia("(prefers-reduced-motion: reduce)"),
    params = new URLSearchParams(location.search);
  const resolveText = {
    0: "Cover 1 leaves a safety free in the middle. Cover 0 commits to matchups without that extra layer.",
    1: "Cover 3 can show the same lone high safety. Watch for corners following people in Cover 1 or dropping to grass in Cover 3.",
    M: "Cover 2 also has two high safeties. Look underneath. A defender running with a receiver across the field is a clue for 2-Man.",
    2: "In 2-Man the corners match receivers. In basic Cover 2 zone they can release a deep route and protect the flat.",
    3: "The middle safety takes one third. Unlike Cover 1, the corners have deep space to protect.",
    4: "Two high safeties can look like Cover 2. In quarters, both outside corners drop into the deep field as well.",
  };
  const shuffle = (list) => {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const totals = () =>
    rounds.reduce(
      (s, x) => s + Number(x.call === x.code) + Number(x.answer === 0),
      0,
    );
  let unlock,
    rounds = [],
    i = 0,
    cur,
    phase = "read",
    view,
    request,
    url,
    version = 0,
    full = false,
    marks = true,
    speed = false,
    ready = false,
    busy = false,
    lock = false,
    lookup,
    libraryCode,
    playToken = 0;
  function message(m, action) {
    set("warning", m);
    show("problem", true);
    show("retry", !!action);
    $("retry").onclick = action || null;
  }
  function stop() {
    playToken++;
    video.pause();
    full = false;
  }
  function unload() {
    stop();
    ready = false;
    request?.abort();
    video.onloadedmetadata =
      video.onerror =
      video.onseeked =
      video.onloadeddata =
        null;
    video.removeAttribute("src");
    video.load();
    if (url) URL.revokeObjectURL(url);
    url = null;
  }
  function logSet(data, db) {
    const items = [];
    for (const [idx, s] of db.snaps.entries()) {
      const f = Coverage.lookup(data, db, idx);
      if (!f || !Coverage.eligible(f.code)) continue;
      const elapsed = s[8],
        q =
          "Q" +
          s[7] +
          " " +
          Math.floor(elapsed / 60) +
          ":" +
          String(elapsed % 60).padStart(2, "0");
      const result = [
        "Run",
        "Sack",
        "Quarterback scramble",
        "Interception",
        "Complete",
        "Incomplete",
      ][s[14]];
      items.push({
        ...f,
        off: db.teams[s[2]],
        def: db.teams[s[3]],
        clock: q,
        down:
          s[4] +
          ["", "st", "nd", "rd", "th"][s[4]] +
          " & " +
          (s[5] === s[6] ? "goal" : s[5]),
        finish:
          db.games[s[0]][1] +
          " · " +
          result +
          (s[14] === 4 || s[14] === 1 || s[14] === 2
            ? " for " + s[13] + " yards"
            : "") +
          (s[15] ? " · Touchdown" : "") +
          ".",
      });
    }
    if (!items.length) throw Error();
    return items;
  }
  async function practice(key, code) {
    const epoch = ++version;
    unload();
    busy = true;
    show("problem", false);
    show("game", false);
    press("filmMode", false);
    press("practiceMode", true);
    set("practiceMode", "Loading…");
    try {
      if (!lookup)
        lookup = Promise.all([
          Coverage.load(),
          fetch("snaps.json").then((r) => {
            if (!r.ok) throw Error();
            return r.json();
          }),
        ])
          .then(([a, b]) => logSet(a, b))
          .catch((e) => {
            lookup = null;
            throw e;
          });
      const records = await lookup;
      if (epoch !== version) return;
      const selector = $("club");
      if (selector.options.length === 1) {
        for (const team of [...new Set(records.map((r) => r.def))].sort())
          selector.add(new Option(team, team));
      }
      if (key) selector.value = "";
      const pool = selector.value
        ? records.filter((r) => r.def === selector.value)
        : records;
      set(
        "poolSize",
        pool.length.toLocaleString("en-US") + " situations · 2024–25",
      );
      const forced = key ? pool.find((x) => x.key === key) : null;
      const first = forced?.code || code;
      const availableCodes = [...new Set(pool.map((r) => r.code))];
      const order = (
        first
          ? [first, ...shuffle(availableCodes.filter((k) => k !== first))]
          : shuffle(availableCodes)
      ).slice(0, 5);
      const batch = order.map((c, j) => {
        const available = pool.filter((r) => r.code === c);
        const base =
          j === 0 && forced
            ? forced
            : available[Math.floor(Math.random() * available.length)];
        const alt = shuffle(basic.filter((k) => k !== c));
        return {
          ...base,
          options: shuffle([c, alt[0], alt[1]]),
          job: Math.floor(Math.random() * 2),
          cue: "Read the blue defenders. White routes are examples. Count the deep zones, then check the underneath matchups.",
          hint: rules[c].read,
          lesson: resolveText[c],
        };
      });
      start(batch);
      if (key && !forced)
        message(
          "That play isn’t in this set. Here are five other charted plays.",
        );
    } catch {
      if (epoch !== version) return;
      busy = false;
      set("practiceMode", "Playbook");
      message("Couldn’t load the playbook. Retry or switch to NFL film.", () =>
        practice(key, code),
      );
    }
  }
  function start(group) {
    version++;
    busy = false;
    set("practiceMode", "Playbook");
    show("problem", false);
    show("game", true);
    rounds = group.map(({ call, answer, ...p }) => ({
      ...p,
      order: shuffle([0, 1, 2]),
    }));
    i = 0;
    press("filmMode", !!rounds[0].id);
    press("practiceMode", !rounds[0].id);
    open();
  }
  function updateScore() {
    const played = rounds.reduce(
      (n, r) => n + Number(r.call != null) + Number(r.answer != null),
      0,
    );
    set("playNum", "Play " + (i + 1) + " / " + rounds.length);
    set("points", totals() + " / " + 2 * rounds.length);
    $("points").title = totals() + " correct in " + played + " answers";
    $("progress").replaceChildren(
      ...rounds.map((r, j) => {
        const b = document.createElement("i");
        b.className =
          r.answer == null
            ? j === i
              ? "now"
              : ""
            : ["none", "half", "full"][
                Number(r.call === r.code) + Number(!r.answer)
              ];
        return b;
      }),
    );
  }
  function open() {
    unload();
    version++;
    cur = rounds[i];
    phase = "read";
    lock = false;
    show("problem", false);
    set(
      "matchup",
      cur.def +
        " defense vs " +
        cur.off +
        "  ·  " +
        cur.down +
        "  ·  " +
        cur.clock,
    );
    $("matchup").title =
      cur.game.slice(0, 4) +
      " season · Week " +
      Number(cur.game.split("_")[1]) +
      " · Play " +
      cur.pid;
    show("facts", false);
    show("trends", false);
    $("trends").open = false;
    show("filters", !cur.id);
    updateScore();
    render();
    show("frames", !!cur.id);
    show("loading", !!cur.id);
    if (cur.id) {
      display("after");
      getFilm();
    } else display("board");
    if ($("game").getBoundingClientRect().top < 0)
      $("game").scrollIntoView({ block: "start" });
  }
  async function getFilm() {
    const token = version;
    request = new AbortController();
    const fail = () => {
      if (token !== version) return;
      ready = false;
      show("loading", false);
      message(
        "Film unavailable. The board and both questions still work.",
        () => {
          unload();
          version++;
          show("problem", false);
          show("loading", true);
          display("after");
          getFilm();
        },
      );
      display("board");
      if (phase === "read")
        set(
          "cue",
          "Count the deep defenders. Then check for man or zone underneath.",
        );
    };
    try {
      const res = await fetch("clips/qb/" + cur.id + ".mp4", {
        signal: request.signal,
      });
      if (!res.ok) throw Error();
      const data = await res.blob();
      if (token !== version) return;
      url = URL.createObjectURL(data);
      video.onerror = fail;
      video.onloadedmetadata = () => {
        if (token !== version) return;
        video.playbackRate = speed ? 0.5 : 1;
        video.currentTime = cur.cut;
      };
      video.onseeked = () => {
        if (token !== version) return;
        if (!ready) {
          ready = true;
          if (phase === "read") set("cue", cur.cue);
          show("loading", false);
          display(view === "board" ? "board" : "after");
        }
        paint();
      };
      video.src = url;
      video.load();
    } catch (e) {
      if (e.name !== "AbortError") fail();
    }
  }
  function icon() {
    const pause = !video.paused;
    $("play").innerHTML =
      '<svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="currentColor"><path d="' +
      (pause ? "M5 4h5v16H5zM14 4h5v16h-5z" : "M6 3L21 12L6 21Z") +
      '"/></svg>';
    const label = pause
      ? "Pause film"
      : phase === "done"
        ? "Play full clip"
        : "Play to the read";
    $("play").title = label;
    $("play").setAttribute("aria-label", label);
  }
  function paint() {
    if (!cur?.id || !ready || view === "board") {
      set("ink", "");
      return;
    }
    const t = video.currentTime,
      early = Math.abs(t - 0.25) < 0.02,
      late = Math.abs(t - cur.cut) < 0.02;
    $("seek").value = t;
    $("ink").innerHTML =
      marks && video.paused && !video.seeking && (early || late)
        ? Board.ink(early ? cur.early : cur.late)
        : "";
    press("before", early);
    press("after", late);
  }
  function display(next) {
    stop();
    view = next;
    const d = next === "board";
    show("film", !d);
    show("filmBar", !d);
    show("diagram", d);
    show("ink", !d);
    show("loading", !d && !ready);
    for (const k of ["before", "after", "boardTab"])
      press(k, k === (d ? "boardTab" : next));
    show("watch", d && ready && phase === "done");
    for (const k of ["before", "after", "play", "seek", "marks", "slow"])
      $(k).disabled = !ready;
    show("boardTab", phase !== "read" || d);
    for (const b of $("answers").children) b.disabled = !ready && !d;
    press("marks", marks);
    press("slow", speed);
    $("key").classList.toggle("board", d);
    set(
      "key",
      d
        ? phase === "job"
          ? "Pick a spot · Diagram only"
          : phase === "done"
            ? cur.answer
              ? "✓ Correct   × Your pick"
              : "✓ Correct spot"
            : "Teaching diagram · Blue defends"
        : marks
          ? "Key defenders"
          : "",
    );
    if (d) {
      draw();
      return;
    }
    $("seek").max = phase === "done" && ready ? video.duration : cur.cut;
    const frame = next === "before" ? 0.25 : cur.cut;
    if (ready && Math.abs(video.currentTime - frame) > 0.0001)
      video.currentTime = frame;
    paint();
    icon();
  }
  function playClip(fromStart = false) {
    if (!ready || view === "board") return;
    if (!video.paused) {
      stop();
      paint();
      return;
    }
    full = phase === "done";
    if (
      fromStart ||
      video.currentTime >= (full ? video.duration : cur.cut) - 0.04
    )
      video.currentTime = 0;
    const token = ++playToken;
    const loop = () => {
      if (token !== playToken || video.paused) return;
      if (!full && video.currentTime >= cur.cut - 0.008) {
        display("after");
        return;
      }
      paint();
      requestAnimationFrame(loop);
    };
    set("ink", "");
    video
      .play()
      .then(loop)
      .catch(() => {
        if (token === playToken)
          message("Playback paused. Use the play button to resume.");
      });
  }
  video.onpause = video.onplay = () => {
    icon();
    paint();
  };
  video.ontimeupdate = () => {
    if (
      ready &&
      !full &&
      phase !== "done" &&
      video.currentTime > cur.cut + 0.04
    )
      display("after");
    else paint();
  };
  video.onended = () => {
    if (cur?.id && ready) display("after");
  };
  $("before").onclick = () => display("before");
  $("after").onclick = () => display("after");
  $("watch").onclick = () => {
    display("after");
    playClip(true);
  };
  $("boardTab").onclick = () => display("board");
  $("play").onclick = () => playClip();
  $("marks").onclick = () => {
    marks = !marks;
    press("marks", marks);
    set("key", marks ? "Key defenders" : "");
    paint();
  };
  $("slow").onclick = () => {
    speed = !speed;
    press("slow", speed);
    video.playbackRate = speed ? 0.5 : 1;
  };
  $("seek").oninput = (e) => {
    stop();
    video.currentTime = Number(e.target.value);
    paint();
  };
  function draw(preview = -1) {
    if (view !== "board") return;
    const job = phase === "read" ? null : rules[cur.code].jobs[cur.job];
    $("diagram").innerHTML = Board.field(
      cur.code,
      job,
      cur.order,
      phase === "done",
      preview,
      cur.answer,
    );
  }
  async function showHistory(play) {
    try {
      const db = await Coverage.load();
      if (cur !== play || phase !== "done") return;
      const record = db[play.game]?.[play.pid];
      if (!record || record[0] !== play.code || record[2] !== play.def) return;
      const [, , , route, seconds, pressure] = record;
      set(
        "route",
        route ? route.charAt(0).toUpperCase() + route.slice(1) : "—",
      );
      set("duration", seconds == null ? "—" : seconds.toFixed(2) + " s");
      set("pressure", pressure == null ? "—" : pressure ? "Yes" : "No");
      show("facts", true);
      const { total, counts } = Coverage.history(db, play);
      if (!total) return;
      const n = counts[play.code] || 0;
      set(
        "trendTitle",
        play.def +
          " used " +
          names[play.code] +
          " on " +
          n +
          " of " +
          total +
          " earlier " +
          (total === 1 ? "dropback" : "dropbacks"),
      );
      const bars = Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .map(([code, count]) => {
          const row = document.createElement("div"),
            label = document.createElement("span"),
            bar = document.createElement("i"),
            val = document.createElement("b");
          label.textContent = names[code];
          val.textContent = count;
          bar.style.width = (100 * count) / total + "%";
          if (code === play.code) row.className = "selected";
          row.append(label, bar, val);
          return row;
        });
      $("distribution").replaceChildren(...bars);
      show("trends", true);
    } catch {
      /* History is optional when the chart cannot be loaded. */
    }
  }
  function pick(k) {
    if (
      lock ||
      busy ||
      $("game").hidden ||
      !cur ||
      phase === "done" ||
      !Number.isInteger(k) ||
      k < 0 ||
      k > 2 ||
      (!ready && view !== "board")
    )
      return;
    lock = true;
    clearTimeout(unlock);
    unlock = setTimeout(() => (lock = false), 340);
    if (phase === "read") {
      cur.call = cur.options[k];
      phase = "job";
      set(
        "announce",
        (cur.call === cur.code
          ? "Correct. "
          : "You picked " + names[cur.call] + ". ") +
          "The chart says " +
          names[cur.code] +
          ". Now choose the assignment.",
      );
      display("board");
    } else {
      cur.answer = cur.order[k];
      phase = "done";
      set(
        "announce",
        (cur.answer === 0 ? "Correct. " : "Review the assignment. ") +
          spots[rules[cur.code].jobs[cur.job][3][0]][2] +
          ". " +
          totals() +
          " points.",
      );
      display("board");
      if (cur.id && ready && !reduced.matches) {
        // A tap on any film control cancels the automatic transition.
        const pending = playToken;
        setTimeout(() => {
          if (playToken !== pending || !ready || phase !== "done") return;
          display("after");
          playClip(true);
        }, 1650);
      }
    }
    updateScore();
    render();
    $("question").focus({ preventScroll: true });
    if (innerWidth <= 865) $("stage").scrollIntoView({ block: "start" });
  }
  $("diagram").onclick = (e) => {
    const spot = e.target.closest("[data-spot]");
    if (spot && phase === "job") pick(Number(spot.dataset.spot));
  };
  const keyLetter = (n) => "ABC"[n];
  function render() {
    $("teaching")?.remove();
    const r = rules[cur.code],
      job = r.jobs[cur.job],
      right = cur.call === cur.code;
    const reading = phase === "read",
      done = phase === "done",
      last = i + 1 === rounds.length;
    $("hint").open = false;
    show("hint", !done);
    show("outcome", done);
    $("answers").replaceChildren();
    set(
      "step",
      reading
        ? "01   /   Call the coverage"
        : done
          ? +right + Number(!cur.answer) + " of 2 points · " + names[cur.code]
          : right
            ? "Correct · " + names[cur.code]
            : "You chose " + names[cur.call] + " · Answer " + names[cur.code],
    );
    $("step").style.color = reading ? "" : right ? "var(--green)" : "#ffb48e";
    set(
      "question",
      reading
        ? "What’s the coverage?"
        : done
          ? spots[job[3][0]][2]
          : "You’re the " + job[0].toLowerCase() + ".",
    );
    set(
      "cue",
      reading
        ? cur.cue
        : done
          ? (cur.answer
              ? "You chose " + spots[job[3][cur.answer]][2].toLowerCase() + ". "
              : "Good read. ") + job[4]
          : job[2],
    );
    if (done) {
      showHistory(cur);
      show("flip", !!cur.id);
      if (cur.id) $("flip").href = "qb.html?clip=" + encodeURIComponent(cur.id);
      const head = document.createElement("strong");
      head.textContent =
        names[cur.code] +
        " · " +
        (cur.rush == null ? r.summary : cur.rush + " rushed");
      $("result").replaceChildren(
        head,
        document.createTextNode(cur.finish + " " + cur.lesson),
      );
      set(
        "detail",
        rounds.filter((p) => p.code === p.call).length +
          " / " +
          rounds.length +
          " coverages   ·   " +
          rounds.filter((p) => p.answer === 0).length +
          " / " +
          rounds.length +
          " assignments",
      );
      show("detail", last);
      set(
        "next",
        last
          ? cur.id
            ? "Play five more on the board →"
            : "Deal five more plays →"
          : "Next play →",
      );
      if (last) {
        set("step", "Final score · " + totals() + " / " + 2 * rounds.length);
        $("step").style.color = "var(--ice)";
      }
      show(
        "reset",
        last && rounds.some((p) => p.call !== p.code || p.answer !== 0),
      );
      return;
    }
    if (!reading) {
      const coaching = document.createElement("p");
      coaching.id = "teaching";
      coaching.textContent = cur.lesson;
      $("answers").before(coaching);
      $("hint").querySelector("summary").textContent = "Explain the assignment";
      set("hintText", r.read + " " + job[4]);
    } else {
      $("hint").querySelector("summary").textContent = "Give me a clue";
      set("hintText", cur.hint);
    }
    (reading ? cur.options : cur.order).forEach((v, k) => {
      const b = document.createElement("button");
      b.className = reading ? "choice" : "choice job";
      b.innerHTML =
        (reading
          ? Board.mini(v) +
            "<span>" +
            names[v] +
            "<small>" +
            rules[v].summary +
            "</small></span>"
          : "<b>" +
            keyLetter(k) +
            "</b><span>" +
            spots[job[3][v]][2] +
            "</span>") +
        "<kbd>" +
        (k + 1) +
        "</kbd>";
      b.onclick = () => pick(k);
      if (!reading) {
        b.onmouseenter = b.onfocus = () => draw(k);
        b.onmouseleave = b.onblur = () => draw();
      }
      $("answers").append(b);
    });
  }
  $("next").onclick = () => {
    if (phase !== "done" || busy) return;
    if (i + 1 < rounds.length) {
      i++;
      open();
    } else practice();
  };
  $("reset").onclick = () => {
    start(rounds.filter((x) => x.call !== x.code || x.answer !== 0));
  };
  document.addEventListener("keydown", (e) => {
    if (
      e.repeat ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      ["INPUT", "SELECT"].includes(e.target.tagName)
    )
      return;
    if (["1", "2", "3"].includes(e.key)) pick(Number(e.key) - 1);
    else if (phase === "job" && "abc".includes(e.key.toLowerCase()))
      pick("abc".indexOf(e.key.toLowerCase()));
  });
  for (const k of basic) {
    const b = document.createElement("button");
    b.setAttribute("aria-pressed", "false");
    b.innerHTML =
      Board.mini(k) +
      "<b>" +
      names[k] +
      "</b><small>" +
      rules[k].summary +
      "</small>";
    b.onclick = () => {
      libraryCode = k;
      for (const p of $("library").children)
        p.setAttribute("aria-pressed", String(p === b));
      $("example").innerHTML = Board.field(k);
      set("coverageLabel", rules[k].summary);
      set("type", names[k]);
      set("gloss", rules[k].read);
      set("compare", resolveText[k]);
      show("lesson", true);
      $("lesson").scrollIntoView({
        block: "nearest",
        behavior: reduced.matches ? "instant" : "smooth",
      });
    };
    $("library").append(b);
  }
  $("club").onchange = () => practice();
  $("practiceOne").onclick = () => practice(null, libraryCode);
  function filmStart(id) {
    const first = clips.find((c) => c.id === id) || clips[0];
    start([first, ...clips.filter((c) => c !== first)]);
  }
  $("filmMode").onclick = () => {
    if (
      !cur?.id ||
      busy ||
      !$("problem").hidden ||
      rounds.length !== 5 ||
      (phase === "done" && i === rounds.length - 1)
    )
      filmStart();
  };
  $("practiceMode").onclick = () => {
    if (
      !busy &&
      (cur?.id ||
        !cur ||
        !$("problem").hidden ||
        (phase === "done" && i === rounds.length - 1))
    )
      practice();
  };
  if (params.has("play")) practice(params.get("play"));
  else filmStart(params.get("clip"));
})();
