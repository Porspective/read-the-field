"use strict";
(() => {
  const el = (id) => document.getElementById(id),
    text = (id, v) => (el(id).textContent = v);
  const letters = "ABCDE",
    dots = el("dots"),
    svg = el("grid");
  let deck = [],
    pool = [],
    round,
    guess,
    answered,
    raf,
    scale,
    transform,
    playIndex = 0,
    you = 0,
    model = 0,
    markerButtons = [],
    options = [],
    predict,
    series = [];
  function draw(tag, attrs, parent = svg) {
    const p = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) p.setAttribute(k, v);
    parent.append(p);
    return p;
  }
  function background() {
    svg.replaceChildren();
    const all = [
      round.passer,
      ...round.defenders,
      ...round.line,
      ...round.options.map((p) => p.path),
    ].flat();
    const xs = all.map((p) => p[0]),
      ys = all.map((p) => p[1]);
    const left = Math.min(...xs),
      right = Math.max(...xs),
      top = Math.max(...ys),
      bottom = Math.min(...ys);
    scale = Math.min(18, 620 / (right - left), 390 / (top - bottom));
    transform = ([x, y]) => [
      360 + scale * (x - (left + right) / 2),
      248 - scale * (y - (top + bottom) / 2),
    ];
  }
  function paint(frame) {
    if (!svg.firstChild) {
      const turf = draw("g", {});
      const [qx, qy] = transform([0, 0]);
      for (let i = -12; i <= 15; i++) {
        const y = qy - 5 * scale * i;
        if (y < 0 || y > 495 + 5 * scale) continue;
        if (i % 2 === 0)
          draw(
            "rect",
            {
              x: 0,
              y: y - 5 * scale,
              width: 720,
              height: 5 * scale,
              fill: "#0c403a",
            },
            turf,
          );
        draw(
          "path",
          {
            d: "M0 " + y + "H720",
            stroke: "#84b6a6",
            "stroke-opacity": 0.34,
            "stroke-width": 1.4,
          },
          turf,
        );
        for (let j = 0; j < 5; j++)
          for (const x of [34, 246, 474, 686])
            draw(
              "path",
              {
                d: "M" + (x - 4) + " " + (y - j * scale) + "h8",
                stroke: "#aecebb",
                "stroke-opacity": 0.45,
                "stroke-width": 1.4,
              },
              turf,
            );
      }
    }
    while (svg.childElementCount > 1) svg.lastChild.remove();
    const [qx, qy] = transform([0, 0]);
    function point(path) {
      const i = Math.floor(frame),
        t = frame - i;
      return transform(
        path[i].map((v, j) => v + (path[Math.min(5, i + 1)][j] - v) * t),
      );
    }
    for (const [paths, type] of [
      [round.defenders, "defense"],
      [round.line, "block"],
      [[round.passer], "qb"],
    ]) {
      for (const path of paths) {
        const [x, y] = point(path);
        if (type === "block")
          draw("rect", {
            x: x - 6,
            y: y - 6,
            width: 12,
            height: 12,
            rx: 2,
            fill: "#ced9d5",
            stroke: "#112e29",
            "stroke-width": 2,
          });
        else if (type === "defense") {
          draw("circle", {
            cx: x,
            cy: y,
            r: 8,
            fill: "#ff997d",
            stroke: "#431f1a",
            "stroke-width": 2,
          });
        } else {
          draw("circle", {
            cx: x,
            cy: y,
            r: 14,
            fill: "#062325",
            stroke: "#75edfc",
            "stroke-width": 3,
          });
          draw("text", {
            x,
            y: y + 4,
            "text-anchor": "middle",
            fill: "#75edfc",
            "font-size": 12,
            "font-weight": 800,
          }).textContent = "QB";
        }
      }
    }
    const anchors = round.options.map(({ path }, i) => {
      const [x, y] = point(path);
      const line = path
        .slice(0, Math.floor(frame) + 1)
        .map(transform)
        .concat([[x, y]]);
      draw("polyline", {
        points: line.map((p) => p.join(",")).join(" "),
        fill: "none",
        stroke: answered && i !== round.answer ? "#9ab6b1" : "#daff59",
        "stroke-width": 4,
        "stroke-opacity": 0.85,
        "stroke-linecap": "round",
      });
      if (answered && i === round.answer && frame === 5) {
        draw("line", {
          x1: qx,
          y1: qy,
          x2: x,
          y2: y,
          stroke: "#daff59",
          "stroke-width": 2.5,
          "stroke-dasharray": "5 7",
        });
        draw("circle", {
          cx: x,
          cy: y,
          r: 24,
          fill: "none",
          stroke: "#daff59",
          "stroke-width": 2,
        });
      }
      return { x, y, a: x, b: y };
    });
    // Keep touch labels apart while leader lines preserve true coordinates.
    const radius = Math.max(18, (14 * 720) / Math.max(280, svg.clientWidth));
    for (let iter = 0; iter < 22; iter++)
      for (const [i, m] of anchors.entries()) {
        const obstacles = [
          ...anchors.slice(0, i),
          ...anchors.slice(i + 1),
          { a: qx, b: qy },
        ];
        for (const o of obstacles) {
          const dx = m.a - o.a,
            dy = m.b - o.b,
            d = Math.hypot(dx, dy);
          if (d >= 2 * radius) continue;
          const push = (2 * radius - d) * 0.52;
          m.a += push * (d ? dx / d : 1);
          m.b += push * (d ? dy / d : 0);
        }
        m.a = Math.min(720 - radius, Math.max(radius, m.a));
        m.b = Math.min(495 - radius, Math.max(radius, m.b));
      }
    anchors.forEach(({ x, y, a, b }, i) => {
      const marker = markerButtons[i];
      marker.style.left = a / 7.2 + "%";
      marker.style.top = b / 4.95 + "%";
      if (Math.hypot(a - x, b - y) > 4) {
        draw("line", {
          x1: x,
          y1: y,
          x2: a,
          y2: b,
          stroke: "white",
          "stroke-width": 2,
        });
        draw("circle", { cx: x, cy: y, r: 4, fill: "white" });
      }
    });
    text(
      "stamp",
      answered && frame === 5
        ? "Target · −0.2 s"
        : "−" + (1.2 - frame * 0.2).toFixed(1) + " s",
    );
  }
  function play() {
    cancelAnimationFrame(raf);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      paint(5);
      return;
    }
    const start = performance.now();
    function tick(t) {
      const f = Math.max(0, Math.min(5, (t - start) / 365));
      paint(f);
      if (f < 5) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
  }
  function makeButton(i, marker) {
    const p = round.options[i],
      button = document.createElement("button");
    button.type = "button";
    button.className = marker ? "target" : "option";
    button.setAttribute(
      "aria-label",
      letters[i] + " · " + p.name + ", " + p.role + " #" + p.number,
    );
    if (marker) button.textContent = letters[i];
    else {
      const badge = document.createElement("b"),
        name = document.createElement("span"),
        meta = document.createElement("small");
      badge.textContent = letters[i];
      name.textContent = p.name;
      meta.textContent = p.role + " · #" + p.number;
      name.append(meta);
      button.append(badge, name, document.createElement("em"));
    }
    button.onclick = () => pick(i);
    for (const event of ["pointerenter", "focus", "pointerleave", "blur"])
      button.addEventListener(event, () => {
        if (answered) return;
        for (const b of [options[i], markerButtons[i]])
          b.classList.toggle(
            "hot",
            event === "focus" || event === "pointerenter",
          );
      });
    return button;
  }
  function open() {
    answered = false;
    round = series[playIndex];
    guess = predict({ options: round.options, defenders: round.defenders });
    text("progressText", "Pass " + (playIndex + 1) + " / 5");
    text(
      "match",
      round.team +
        " · Q" +
        round.q +
        " " +
        round.clock +
        " · " +
        ["", "1st", "2nd", "3rd", "4th"][round.down] +
        " & " +
        round.distance,
    );
    text("prompt", "You’re in the pocket");
    text("question", "Read it like " + round.qb.split(" ").at(-1) + ".");
    text("instruction", "Pick a letter on the field or a name below.");
    el("result").hidden = true;
    markerButtons = round.options.map((_, i) => makeButton(i, true));
    options = round.options.map((_, i) => makeButton(i, false));
    el("markers").replaceChildren(...markerButtons);
    el("choices").replaceChildren(...options);
    background();
    paint(5);
    play();
  }
  function pick(i) {
    if (answered || !round) return;
    answered = true;
    cancelAnimationFrame(raf);
    const target = round.answer,
      right = i === target,
      hit = guess.choice === target;
    you += +right;
    model += +hit;
    text("human", you);
    text("cpu", model);
    dots.children[playIndex].className = right ? "hit" : "miss";
    text(
      "prompt",
      round.complete
        ? "Complete · " + round.yards + " yards"
        : "Incomplete pass",
    );
    text("question", round.options[target].name);
    text(
      "instruction",
      "You chose " +
        letters[i] +
        ". Model chose " +
        letters[guess.choice] +
        ". Target was " +
        letters[target] +
        ".",
    );
    for (const [j, button] of options.entries()) {
      const state =
        j === target
          ? "answer"
          : j === i
            ? "wrong"
            : j === guess.choice
              ? "modelPick"
              : "other";
      for (const b of [button, markerButtons[j]]) {
        b.disabled = true;
        b.classList.remove("hot");
        b.classList.add(state);
      }
      button.querySelector("em").textContent =
        (guess.probs[j] * 100).toFixed(0) + "%";
      const tags = [
        j === target ? "Target" : "",
        j === i ? "You" : "",
        j === guess.choice ? "Model" : "",
      ].filter(Boolean);
      if (tags.length)
        button.querySelector("small").textContent = tags.join(" · ");
    }
    paint(5);
    const done = playIndex === 4;
    text(
      "verdict",
      done
        ? (you === model
            ? "Tie game"
            : you > model
              ? "You win"
              : "Model wins") +
            " · " +
            you +
            "–" +
            model
        : right
          ? hit
            ? "Both called it"
            : "Your point"
          : hit
            ? "Model point"
            : "Both missed",
    );
    const name = round.options[guess.choice].name;
    const gap = Math.min(
      ...round.defenders.map((path) =>
        Math.hypot(
          ...path
            .at(-1)
            .map((v, k) => v - round.options[guess.choice].path.at(-1)[k]),
        ),
      ),
    );
    text(
      "explain",
      name +
        " had " +
        gap.toFixed(1) +
        " yd of separation at the freeze. The percentages show its target estimates.",
    );
    text("next", done ? "Play another five ↻" : "Next pass →");
    el("result").hidden = false;
    if (innerWidth < 850) el("question").scrollIntoView({ block: "start" });
    else el("next").focus({ preventScroll: true });
  }
  function start() {
    if (deck.length < 5) {
      deck = pool.slice();
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
      }
    }
    series = deck.splice(0, 5);
    playIndex = you = model = 0;
    text("human", 0);
    text("cpu", 0);
    dots.replaceChildren(...series.map(() => document.createElement("i")));
    open();
  }
  el("next").onclick = () => {
    if (!answered) return;
    if (++playIndex === 5) start();
    else open();
    if (innerWidth < 850) el("game").scrollIntoView({ block: "start" });
    el("question").focus({ preventScroll: true });
  };
  el("replay").onclick = play;
  window.addEventListener("keydown", (e) => {
    if (
      !round ||
      e.repeat ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.target.closest("details")
    )
      return;
    const i = letters.indexOf(e.key.toUpperCase());
    if (i >= 0 && e.key.length === 1) pick(i);
  });
  window.addEventListener("resize", () => {
    if (round) {
      cancelAnimationFrame(raf);
      paint(5);
    }
  });
  fetch("qb-plays.json")
    .then((r) => r.json())
    .then((plays) => {
      const train = plays.filter((p) => p.q <= 2);
      pool = plays.filter((p) => p.q > 2);
      if (pool.length < 5) throw Error();
      predict = Quarterback.train(train);
      text(
        "record",
        "Across the entire second half it chose " +
          pool.filter((p) => predict(p).choice === p.answer).length +
          " of " +
          pool.length +
          " intended targets correctly.",
      );
      el("load").hidden = true;
      el("game").hidden = false;
      start();
    })
    .catch(() => {
      el("game").hidden = true;
      el("load").hidden = false;
      text("load", "Couldn’t load the game. Check your connection and reload.");
    });
})();
