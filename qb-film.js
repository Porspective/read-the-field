"use strict";
(() => {
  const $ = (id) => document.getElementById(id),
    text = (id, v) => {
      if ($(id).textContent !== v) $(id).textContent = v;
    };
  const video = $("source"),
    canvas = $("broadcast"),
    ctx = canvas.getContext("2d"),
    edges = new FieldEdges(),
    letters = "ABCDE",
    reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let predict,
    series,
    round,
    guess,
    turn,
    human,
    cpu,
    selection,
    phase = "loading",
    animation,
    epoch = 0,
    marked = false,
    slow = false,
    bounds = true;
  const score = () => {
    text("human", String(human));
    text("cpu", String(cpu));
  };
  function showMessage(label, action, callback) {
    $("resume").hidden = !action;
    $("notice").hidden = false;
    text("noticeText", label);
    text("resume", action);
    $("resume").onclick = callback;
  }
  function paint(t) {
    if (video.readyState < 2) return;
    const scale = Math.min(
      canvas.width / video.videoWidth,
      canvas.height / video.videoHeight,
    );
    const w = scale * video.videoWidth,
      h = scale * video.videoHeight,
      x = (canvas.width - w) / 2,
      y = (canvas.height - h) / 2;
    if (x || y) ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(video, x, y, w, h);
    const lines = bounds ? edges.draw(ctx, video, t, x, y, w, h) : [];
    text("edgeState", bounds ? FieldEdges.label(lines) : "Boundaries off");
    $("played").style.width = (100 * t) / video.duration + "%";
    text("timeState", t.toFixed(1) + " / " + video.duration.toFixed(1) + " s");
  }
  function spot(i, placed) {
    const [, x, y] = round.options[i];
    if (uploaded) {
      const size = Math.min(
        84,
        Math.max(40, (720 * 35) / $("pitch").clientWidth),
      );
      const spots = [];
      for (const radius of [1, 1.6, 2.3])
        for (const deg of [0, -60, 60, -90, 90, 180]) {
          const a = (deg * Math.PI) / 180;
          const u = Math.max(
            size / 2,
            Math.min(720 - size / 2, x + size * radius * Math.sin(a)),
          );
          const v = Math.max(
            size / 2,
            Math.min(405 - size / 2, y - size * radius * Math.cos(a)),
          );
          const separation = Math.min(
            ...placed.map(([a, b]) => Math.hypot(a - u, b - v)),
          );
          const helmet = Math.min(
            ...round.options.map(([, a, b]) => Math.hypot(a - u, b - v)),
          );
          spots.push({
            u,
            v,
            rank:
              Math.min(1, separation / size) * 4 +
              Math.min(1, helmet / (0.78 * size)) -
              radius * 0.12 -
              Math.abs(deg) * 0.001,
          });
        }
      const { u, v } = spots.sort((a, b) => b.rank - a.rank)[0];
      placed.push([u, v]);
      return [x, y, u, v];
    }
    // Keep the button above the helmet. Fan out labels on narrow phones.
    const offset =
      round.id === "ari"
        ? [
            [0, -42],
            [52, -26],
            [-37, -19],
          ][i]
        : round.id === "sea"
          ? [
              [0, -42],
              [35, -33],
              [-37, -31],
            ][i]
          : round.id === "la"
            ? [
                [0, -42],
                [28, -37],
                [-33, -32],
              ][i]
            : round.id === "mia"
              ? [
                  [0, -40],
                  [-43, 5],
                  [28, -37],
                ][i]
              : [0, -39];
    return [
      x,
      y,
      Math.max(37, Math.min(683, x + offset[0])),
      Math.max(34, y + offset[1]),
    ];
  }
  function markers() {
    const active = phase === "pick" || phase === "review";
    $("grid").hidden = $("markers").hidden = !active;
    $("grid").replaceChildren();
    $("markers").replaceChildren();
    if (!active) return;
    const placed = [];
    round.options.forEach((r, i) => {
      const [x, y, u, v] = spot(i, placed);
      const line = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "path",
      );
      line.setAttribute("d", "M" + u + " " + v + "L" + x + " " + (y - 6));
      line.setAttribute("stroke", "#0b181e");
      line.setAttribute("stroke-width", 5);
      const center = line.cloneNode();
      center.setAttribute(
        "stroke",
        selection == null || i === round.answer ? "#daff59" : "white",
      );
      center.setAttribute("stroke-width", 2.5);
      $("grid").append(line, center);
      const b = document.createElement("button");
      b.className = "target";
      b.textContent = letters[i];
      b.style.left = u / 7.2 + "%";
      b.style.top = v / 4.05 + "%";
      b.setAttribute("aria-label", letters[i] + " · " + r[0]);
      b.disabled = selection != null;
      if (b.disabled) b.classList.add(state(i));
      b.onclick = () => pick(i);
      hover(b, i);
      $("markers").append(b);
    });
  }
  // The player himself is a tap target too, especially useful on phones.
  $("pitch").addEventListener("click", (event) => {
    if (phase !== "pick" || event.target.closest("button")) return;
    const box = $("pitch").getBoundingClientRect();
    const x = (720 * (event.clientX - box.left)) / box.width,
      y = (405 * (event.clientY - box.top)) / box.height;
    let best = -1,
      distance = Math.max(16, (720 * 11) / box.width);
    round.options.forEach(([, a, b, u, v], i) => {
      const t = Math.max(
        0,
        Math.min(
          1,
          ((x - a) * (u - a) + (y - b) * (v - b)) /
            ((u - a) ** 2 + (v - b) ** 2),
        ),
      );
      const delta = Math.hypot(x - a - t * (u - a), y - b - t * (v - b));
      if (delta < distance) {
        distance = delta;
        best = i;
      }
    });
    if (best >= 0) pick(best);
  });
  function hover(b, i) {
    for (const event of ["pointerenter", "focus", "pointerleave", "blur"])
      b.addEventListener(event, () => {
        if (phase !== "pick") return;
        for (const container of ["markers", "choices"])
          $(container).children[i]?.classList.toggle(
            "hot",
            event === "pointerenter" || event === "focus",
          );
      });
  }
  function state(i) {
    if (uploaded && round.answer == null)
      return i === guess.choice ? "modelPick" : "pending";
    return i === round.answer
      ? "answer"
      : i === selection
        ? "wrong"
        : i === guess.choice
          ? "modelPick"
          : "other";
  }
  function choices() {
    $("choices").replaceChildren();
    round.options.forEach(([name], i) => {
      const b = document.createElement("button");
      b.className = "option";
      const tag = document.createElement("b"),
        label = document.createElement("span"),
        meta = document.createElement("small"),
        prob = document.createElement("em");
      tag.textContent = letters[i];
      label.textContent = name;
      if (selection != null) {
        b.classList.add(state(i));
        meta.textContent = [
          i === selection ? "You" : "",
          i === guess.choice ? "Model" : "",
          i === round.answer ? "Target" : "",
        ]
          .filter(Boolean)
          .join(" · ");
        prob.textContent = Math.round(guess.probs[i] * 100) + "%";
      }
      label.append(meta);
      b.append(tag, label, prob);
      b.disabled = phase !== "pick";
      b.onclick = () => pick(i);
      hover(b, i);
      $("choices").append(b);
    });
  }
  function stop() {
    epoch++;
    cancelAnimationFrame(animation);
    video.pause();
    video.onseeked = video.onloadeddata = video.onended = null;
  }
  function freeze() {
    stop();
    const id = epoch;
    phase = "seeking";
    const finish = () => {
      if (id !== epoch) return;
      if (Math.abs(video.currentTime - round.cut) > 0.06) {
        showMessage(
          "The film could not reach the freeze frame.",
          "Retry",
          uploaded ? () => read(round.cut) : open,
        );
        return;
      }
      video.onseeked = null;
      phase = selection == null ? "pick" : "review";
      text("stamp", selection == null ? "Your call" : "The read");
      if (selection == null)
        text(
          "instruction",
          uploaded
            ? "Tap a receiver or choose a letter. These are estimated routes."
            : "Pick A, B or C on the film or below.",
        );
      paint(round.cut);
      markers();
      choices();
      $("notice").hidden = true;
      $("replay").disabled = false;
      text("replay", selection == null ? "↺ Replay setup" : "↺ Full replay");
      $("readAgain").hidden = true;
    };
    video.onseeked = finish;
    video.currentTime = round.cut + 0.004;
  }
  function roll(from) {
    stop();
    const id = epoch;
    const setup = selection == null;
    phase = setup ? "setup" : "result";
    $("notice").hidden = true;
    $("readAgain").hidden = setup;
    $("replay").disabled = false;
    markers();
    choices();
    text("stamp", setup ? "Pre-throw" : "Replay");
    if (setup)
      text("instruction", "Watch the routes. Pick when the film stops.");
    text("replay", setup ? "↺ Replay setup" : "↺ Full replay");
    edges.reset();
    function tick() {
      if (id !== epoch) return;
      if (video.seeking) {
        animation = requestAnimationFrame(tick);
        return;
      }
      // Only draw pre-throw frames until both decisions are locked. A slow
      // browser may skip over the stop time. Decode the exact frame again.
      if (
        (setup && video.currentTime >= round.cut) ||
        (uploaded && !setup && video.currentTime >= round.cut + 8)
      ) {
        freeze();
        return;
      }
      if (video.readyState >= 2) paint(video.currentTime);
      if (!video.ended) animation = requestAnimationFrame(tick);
    }
    video.onended = () => {
      if (id === epoch) freeze();
    };
    function run() {
      if (id !== epoch) return;
      video.onseeked = null;
      video.muted = true;
      video.playbackRate = slow ? 0.5 : 1;
      video
        .play()
        .then(() => {
          if (id === epoch) tick();
        })
        .catch(() => {
          if (id === epoch)
            showMessage("Playback paused", "Play film", () => roll(from));
        });
    }
    if (Math.abs(video.currentTime - from) > 0.012 || video.seeking) {
      video.onseeked = run;
      video.currentTime = from;
    } else run();
  }
  let blob, request;
  function open() {
    stop();
    edges.reset();
    phase = "loading";
    selection = null;
    round = series[turn];
    guess = predict(filmInputs(round));
    $("result").hidden = $("readAgain").hidden = true;
    $("replay").disabled = true;
    text("question", round.qb + " drops back.");
    text("match", round.teams + " · Q" + round.quarter + " · " + round.down);
    text("prompt", "You’re in the pocket");
    text("stamp", "Loading");
    text("instruction", "Watch the routes. Pick when the film stops.");
    text("progressText", "Pass " + (turn + 1) + " / " + series.length);
    text("timeState", "");
    text("edgeState", "");
    text("replay", "↺ Replay setup");
    markers();
    choices();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    $("played").style.width = "0";
    $("freeze").hidden = true;
    showMessage("Loading film…", "", null);
    $("resume").hidden = true;
    video.onerror = () => {
      stop();
      phase = "error";
      text("stamp", "Unavailable");
      showMessage("Couldn’t load this clip.", "Retry", open);
      text("instruction", "Retry the clip or switch to Route view.");
    };
    video.onloadeddata = () => {
      video.onloadeddata = null;
      $("freeze").hidden = false;
      $("freeze").style.left = (100 * round.cut) / video.duration + "%";
      paint(0);
      if (reduced.matches) freeze();
      else roll(0);
    };
    // Decode from a seekable in-memory file, even on static hosts without
    // byte ranges. Discard the previous edit as soon as the play changes.
    request?.abort();
    const current = (request = new AbortController());
    if (blob) URL.revokeObjectURL(blob);
    blob = null;
    fetch("clips/qb/" + round.id + ".mp4", { signal: current.signal })
      .then((r) => {
        if (!r.ok) throw Error("Unavailable");
        return r.blob();
      })
      .then((data) => {
        if (current.signal.aborted) return;
        video.src = blob = URL.createObjectURL(data);
        video.load();
      })
      .catch(() => {
        if (!current.signal.aborted) video.onerror();
      });
  }
  function pick(i) {
    if (phase !== "pick" || selection != null) return;
    selection = i;
    if (uploaded) return compare();
    const right = i === round.answer,
      model = guess.choice === round.answer,
      done = turn === series.length - 1;
    human += +right;
    cpu += +model;
    score();
    $("dots").children[turn].className = right ? "hit" : "miss";
    text("prompt", round.yards + "-yard touchdown");
    text("question", round.target);
    text(
      "instruction",
      "You chose " +
        letters[i] +
        ". Model chose " +
        letters[guess.choice] +
        ". Target was " +
        letters[round.answer] +
        ".",
    );
    text(
      "verdict",
      done
        ? (human === cpu
            ? "Tie game"
            : human > cpu
              ? "You win"
              : "Model wins") +
            " · " +
            human +
            "–" +
            cpu
        : right
          ? model
            ? "Both called it"
            : "Your point"
          : model
            ? "Model’s point"
            : "Neither called it",
    );
    const top = Math.round(100 * guess.probs[guess.choice]);
    const runner = Math.round(
      100 * guess.probs.slice().sort((a, b) => b - a)[1],
    );
    text(
      "explain",
      top === runner
        ? "The model’s top two picks were less than a point apart."
        : "The model gave " +
            letters[guess.choice] +
            " a " +
            top +
            "% chance among these three routes.",
    );
    text("next", done ? "Play another five ↻" : "Next pass →");
    $("result").hidden = false;
    if (reduced.matches) {
      phase = "review";
      text("stamp", "The read");
      text("replay", "↺ Full replay");
      markers();
      choices();
    } else roll(round.cut + 0.004);
  }
  function start() {
    series = FilmPlays.slice();
    if (marked) {
      for (let i = series.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [series[i], series[j]] = [series[j], series[i]];
      }
    }
    marked = true;
    turn = human = cpu = 0;
    score();
    $("dots").replaceChildren(...series.map(() => document.createElement("i")));
    open();
  }
  // Uploaded film has a separate score. The model commits to a choice
  // before the user sees the candidates or the rest of the play.
  let footage,
    graded = 0,
    uploaded = false,
    scanRequest,
    loadTimeout;
  const settings = ["jersey", "facing"];
  function lockTools(busy) {
    for (const id of [...settings, "rescan", "auto", "frame"])
      $(id).disabled = busy;
  }
  function blank() {
    stop();
    scanRequest?.abort();
    edges.reset();
    phase = "loading";
    selection = round = guess = null;
    $("choices").replaceChildren();
    $("grade").replaceChildren();
    $("gameLog").hidden = true;
    text("gameLog", "");
    $("result").hidden =
      $("grade").hidden =
      $("readAgain").hidden =
      $("freeze").hidden =
        true;
    $("replay").disabled = true;
    text("replay", "↺ Replay setup");
    text("stamp", "Scanning");
    text("prompt", "Your film");
    text("question", "Reading the field");
    text(
      "instruction",
      "Finding likely receivers on this device. Your video stays here.",
    );
    markers();
    lockTools(true);
  }
  function problem(message, broken = false) {
    stop();
    clearTimeout(loadTimeout);
    scanRequest?.abort();
    phase = "error";
    markers();
    text("stamp", "Paused");
    text("question", broken ? "Try another file" : "Try another read");
    text("instruction", message);
    $("choices").replaceChildren();
    $("result").hidden = $("readAgain").hidden = true;
    $("replay").disabled = true;
    $("tools").hidden = broken;
    if (broken) {
      showMessage("Can’t read this file", "Choose film", () =>
        $("local").click(),
      );
    } else {
      lockTools(false);
      $("notice").hidden = true;
      text("match", "Choose a frame before the throw");
      paint(video.currentTime);
    }
  }
  function locate(replay) {
    blank();
    try {
      round = ReceiverScan.infer(
        footage,
        +$("facing").value,
        +$("jersey").value,
      );
      guess = predict(filmInputs(round));
      text(
        "match",
        (round.light ? "Light" : "Dark") +
          " offense " +
          (round.dir > 0 ? "→" : "←") +
          " · " +
          round.options.length +
          " options",
      );
      text("question", "Who’s the target?");
      if (innerWidth <= 850 && $("pitch").getBoundingClientRect().top < 0)
        $("game").scrollIntoView({ block: "start" });
      text("prompt", "Model pick locked");
      $("freeze").hidden = false;
      $("freeze").style.left = (100 * round.cut) / video.duration + "%";
      lockTools(false);
      if (!replay || reduced.matches) freeze();
      else roll(Math.max(0, round.cut - 2.2));
    } catch (e) {
      problem(e.message);
    }
  }
  function setFrame(t) {
    $("frame").value = t;
    text("at", t.toFixed(2) + " s");
  }
  async function read(time = null) {
    blank();
    footage = null;
    setFrame(time ?? 0.1);
    const control = (scanRequest = new AbortController());
    text("match", "Local video");
    showMessage(
      time == null ? "Looking for the snap…" : "Reading the frame…",
      "",
      null,
    );
    try {
      const data = await ReceiverScan.scan(
        video,
        time,
        control.signal,
        (message, t) => {
          if (control.signal.aborted) return;
          showMessage(message, "", null);
          paint(video.currentTime);
          setFrame(t);
        },
      );
      if (control.signal.aborted) return;
      footage = data;
      setFrame(data.cut);
      locate(time == null);
    } catch (e) {
      if (!control.signal.aborted) {
        setFrame(video.currentTime);
        problem(e.message);
      }
    }
  }
  function upload(file) {
    request?.abort();
    clearTimeout(loadTimeout);
    blank();
    footage = null;
    if (!uploaded) {
      uploaded = true;
      human = cpu = 0;
      score();
      $("dots").replaceChildren();
      text("progressText", "0 graded");
      document.querySelector(".tabs a").removeAttribute("aria-current");
      text("mode", "Read the QB · Your film");
      text(
        "intro",
        "Pick a receiver, then watch the throw and compare your read with the model’s.",
      );
      $("upload").querySelector("span").textContent = "New film";
      canvas.setAttribute("aria-label", "Your football video");
    }
    for (const id of settings) $(id).value = "0";
    $("tools").hidden = true;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    $("played").style.width = "0%";
    text("timeState", "");
    text("edgeState", "");
    text("match", "Local video");
    showMessage("Opening film…", "", null);
    if (blob) URL.revokeObjectURL(blob);
    const url = (blob = URL.createObjectURL(file));
    video.onerror = () => {
      if (blob === url)
        problem("Choose a playable video. H.264 MP4 usually works best.", true);
    };
    loadTimeout = setTimeout(() => {
      video.onloadeddata = null;
      video.onerror();
    }, 18000);
    video.onloadeddata = () => {
      if (blob !== url || video.currentSrc !== url) return;
      clearTimeout(loadTimeout);
      video.onloadeddata = null;
      if (
        !Number.isFinite(video.duration) ||
        video.duration < 0.85 ||
        !video.videoWidth
      )
        return problem("Use a seekable clip at least one second long.", true);
      $("tools").hidden = false;
      $("frame").max = video.duration - 0.2;
      paint(0);
      read();
    };
    video.src = url;
    video.load();
  }
  $("local").onchange = () => {
    const file = $("local").files[0];
    $("local").value = "";
    if (file) upload(file);
  };
  $("upload").onclick = () => $("local").click();
  $("auto").onclick = () => {
    for (const id of settings) $(id).value = "0";
    read();
  };
  $("rescan").onclick = () => read(+$("frame").value);
  $("frame").oninput = () => {
    if (phase !== "preview") {
      blank();
      footage = null;
      phase = "preview";
      $("notice").hidden = true;
      text("stamp", "Preview");
      text("question", "Choose a freeze frame");
      text("match", "Your film");
      text(
        "instruction",
        "Stop just before the pass and select Rescan to find the receivers here.",
      );
      lockTools(false);
    }
    const t = +$("frame").value;
    setFrame(t);
    video.onseeked = () => {
      edges.reset();
      paint(video.currentTime);
    };
    video.currentTime = t;
  };
  for (const key of settings)
    $(key).onchange = () => {
      if (footage) locate(false);
    };
  let logs;
  // Only after the pick. A unique scoreboard match is supporting evidence,
  // never a visual identity, a model feature, or an automatic grade.
  async function identify(current, board) {
    if (!board) return;
    try {
      const raw = await ScoreReader.read(ScoreReader.bands(board));
      if (round !== current || !raw) return;
      logs ??= Promise.all(
        ["snaps", "results", "identities"].map(async (key) => {
          const r = await fetch(key + ".json");
          if (!r.ok) throw Error();
          return r.json();
        }),
      ).catch(() => {
        logs = null;
        return [];
      });
      const [db, results, roster] = await logs;
      if (round !== current || !db) return;
      const info = Scout.parse(raw, db.teams);
      if (!Object.keys(info.teamScores).length)
        info.teamScores = FilmIdentity.resolve(info, db, results) || {};
      const index = Scout.archive(db, results, roster).find(info);
      if (index == null) return;
      const row = db.snaps[index],
        game = db.games[row[0]],
        year = Number(game[0].slice(0, 4));
      const people = FilmIdentity.participants(
        { index, year },
        db,
        results,
        roster,
      );
      if (!people.some((p) => p.startsWith("Target "))) return;
      text(
        "gameLog",
        "Possible NFL log · " +
          game[1] +
          " · " +
          db.teams[row[2]] +
          " vs " +
          db.teams[row[3]] +
          " · " +
          people.join(" · "),
      );
      $("gameLog").hidden = false;
    } catch {
      // Scoreboard OCR is optional. The replay and grade stay available.
    }
  }
  function compare() {
    lockTools(true);
    $("tools").hidden = true;
    if (innerWidth <= 850 && $("pitch").getBoundingClientRect().top < 0)
      $("game").scrollIntoView({ block: "start" });
    text("prompt", "Your film · Replay");
    text(
      "question",
      "You " + letters[selection] + " · Model " + letters[guess.choice],
    );
    text(
      "instruction",
      "Watch the throw. Confirm the intended target below to score this pass.",
    );
    text("verdict", "Who was targeted?");
    text(
      "explain",
      "Choose Skip for a run, a missing receiver or an unclear play.",
    );
    $("grade").hidden = $("result").hidden = false;
    $("next").hidden = true;
    const current = round;
    identify(current, footage.before.board);
    for (let index = 0; index <= round.options.length; index++) {
      const button = document.createElement("button");
      const skip = index === round.options.length;
      button.textContent = skip ? "Skip" : letters[index];
      button.onclick = () => {
        if (round !== current || current.answer !== undefined) return;
        round.answer = skip ? null : index;
        if (!skip) {
          graded++;
          human += Number(selection === index);
          cpu += Number(guess.choice === index);
          score();
          text("progressText", graded + " graded");
        }
        text(
          "verdict",
          skip
            ? "Pass skipped"
            : "Target " +
                letters[index] +
                " · " +
                (index === selection
                  ? index === guess.choice
                    ? "Both called it"
                    : "Your point"
                  : index === guess.choice
                    ? "Model’s point"
                    : "Neither called it"),
        );
        text(
          "instruction",
          skip ? "No points awarded." : "Scored using your confirmation.",
        );
        text(
          "explain",
          "The model ranked " +
            letters[guess.choice] +
            " first among " +
            round.options.length +
            " visible options.",
        );
        $("grade").hidden = true;
        $("next").hidden = false;
        text("next", "Choose another video →");
        $("tools").hidden = false;
        lockTools(false);
        freeze();
      };
      $("grade").append(button);
    }
    if (reduced.matches) freeze();
    else roll(round.cut + 0.004);
  }
  $("bounds").onclick = () => {
    bounds = !bounds;
    $("bounds").setAttribute("aria-pressed", String(bounds));
    edges.reset();
    if (phase === "pick" || phase === "review") paint(round.cut);
    else if (uploaded && (phase === "preview" || phase === "error"))
      paint(video.currentTime);
  };
  $("speed").onclick = () => {
    slow = !slow;
    video.playbackRate = slow ? 0.5 : 1;
    $("speed").setAttribute("aria-pressed", String(slow));
  };
  $("replay").onclick = () => roll(uploaded ? Math.max(0, round.cut - 2.2) : 0);
  $("readAgain").onclick = freeze;
  $("next").onclick = () => {
    if (selection == null) return;
    if (uploaded) return $("local").click();
    if (++turn === series.length) start();
    else open();
    if (innerWidth <= 850) $("game").scrollIntoView({ block: "start" });
    $("question").focus({ preventScroll: true });
  };
  window.addEventListener("keydown", (e) => {
    if (
      e.repeat ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.target.closest("details, input, select")
    )
      return;
    const i = letters.indexOf(e.key.toUpperCase());
    if (i >= 0 && i < round?.options.length && e.key.length === 1) pick(i);
  });
  fetch("qb-plays.json")
    .then((r) => r.json())
    .then((plays) => {
      predict = Quarterback.train(
        plays.filter((p) => p.q <= 2),
        true,
      );
      $("load").hidden = true;
      $("game").hidden = false;
      $("upload").disabled = false;
      start();
    })
    .catch(() =>
      text("load", "Couldn’t load the game. Check your connection and reload."),
    );
})();
