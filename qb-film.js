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
    letters = "ABC",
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
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const lines = bounds
      ? edges.draw(ctx, video, t, 0, 0, canvas.width, canvas.height)
      : [];
    text("edgeState", bounds ? FieldEdges.label(lines) : "Boundaries off");
    $("played").style.width = (100 * t) / video.duration + "%";
    text("timeState", t.toFixed(1) + " / " + video.duration.toFixed(1) + " s");
  }
  function spot(i) {
    const [, x, y] = round.options[i];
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
    round.options.forEach((r, i) => {
      const [x, y, u, v] = spot(i);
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
          open,
        );
        return;
      }
      video.onseeked = null;
      phase = selection == null ? "pick" : "review";
      text("stamp", selection == null ? "Your call" : "The read");
      if (selection == null)
        text("instruction", "Pick A, B or C on the film or below.");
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
      if (id !== epoch || video.seeking) return;
      // Only draw pre-throw frames until both decisions are locked. A slow
      // browser may skip over the stop time. Decode the exact frame again.
      if (setup && video.currentTime >= round.cut) {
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
  $("bounds").onclick = () => {
    bounds = !bounds;
    $("bounds").setAttribute("aria-pressed", String(bounds));
    edges.reset();
    if (phase === "pick" || phase === "review") paint(round.cut);
  };
  $("speed").onclick = () => {
    slow = !slow;
    video.playbackRate = slow ? 0.5 : 1;
    $("speed").setAttribute("aria-pressed", String(slow));
  };
  $("replay").onclick = () => roll(0);
  $("readAgain").onclick = freeze;
  $("next").onclick = () => {
    if (selection == null) return;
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
      e.target.closest("details")
    )
      return;
    const i = letters.indexOf(e.key.toUpperCase());
    if (i >= 0 && e.key.length === 1) pick(i);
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
      start();
    })
    .catch(() =>
      text("load", "Couldn’t load the game. Check your connection and reload."),
    );
})();
