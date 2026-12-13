"use strict";
let meter = null,
  pan = null,
  segmentId = 0,
  other = null,
  comparing = false,
  loopBounds = null;
let follow = false;
let crop = { x: 0, y: 0, z: 1 };
function reframe() {
  const a = positionAt(selected),
    b = comparing ? positionAt(other) : null;
  if (!follow || !a) return { x: 0, y: 0, z: 1 };
  const dx = b ? Math.abs(a.x - b.x) : 0,
    dy = b ? Math.abs(a.y - b.y) : 0;
  const z = Math.max(
    1,
    Math.min(2.35, raw.width / (dx + 210), raw.height / (dy + 155)),
  );
  const x = clamp(
    (a.x + (b?.x ?? a.x)) / 2 - raw.width / (2 * z),
    0,
    raw.width * (1 - 1 / z),
  );
  const y = clamp(
    (a.y + (b?.y ?? a.y)) / 2 + 12 - raw.height / (2 * z),
    0,
    raw.height * (1 - 1 / z),
  );
  return { x, y, z };
}
let inking = false,
  tool = "arrow",
  ink = [],
  pending = null;
const setPressed = (id, on) => $(id).setAttribute("aria-pressed", String(on));
function resetStudio() {
  scene = null;
  meter = pan = other = loopBounds = pending = null;
  ink = [];
  follow = false;
  setPressed("follow", false);
  crop = { x: 0, y: 0, z: 1 };
  inking = comparing = false;
  setPressed("match", false);
  setPressed("drawMode", false);
  view.classList.remove("sketch");
  $("inkbar").hidden = $("duel").hidden = true;
  $("panState").textContent = "Track a play to check camera motion.";
}
function cameraFrame(img, t) {
  if (!meter || t < meter.t - 0.001 || t - meter.t > 0.25) {
    meter = new PanMeter(raw.width, raw.height);
    segmentId++;
  }
  if (!pan || pan.t !== t) {
    const m = meter.read(img, t);
    pan = { ...m, id: segmentId + "-" + m.segment };
  }
  return pan;
}
// A hard edit changes many different parts of the image simultaneously.
// Sample tile means to tolerate motion, uniforms and small graphic changes.
let scene = null;
function cameraCut(img, t, init = false) {
  const w = raw.width,
    h = raw.height,
    prev = scene;
  const colors = [];
  const shift = [0, 0, 0];
  let changes = 0,
    total = 0;
  for (let j = 0; j < 6; j++)
    for (let i = 0; i < 10; i++) {
      let r = 0,
        g = 0,
        b = 0;
      for (let v = 0; v < 5; v++)
        for (let u = 0; u < 5; u++) {
          const k =
            4 *
            (Math.floor(((j * 5 + v + 0.5) * h) / 30) * w +
              Math.floor(((i * 5 + u + 0.5) * w) / 50));
          r += img[k];
          g += img[k + 1];
          b += img[k + 2];
        }
      const k = colors.length;
      colors.push(r / 25, g / 25, b / 25);
      if (prev && !init) {
        let diff = 0;
        for (let c = 0; c < 3; c++) {
          const delta = colors[k + c] - prev.colors[k + c];
          shift[c] += delta;
          diff += Math.abs(delta) / 3;
        }
        total += diff;
        if (diff > 26) changes++;
      }
    }
  scene = { colors, t };
  // A fast pan can move a player between tiles with little change
  // to the overall palette. Require both cues for smaller edits.
  const change = shift.reduce((sum, c) => sum + Math.abs(c), 0) / 180;
  return (
    !init &&
    prev &&
    t > prev.t &&
    ((changes >= 33 && total / 60 > 36) ||
      (changes >= 15 && change > 15 && total / 60 > 23))
  );
}
function cameraStart(img) {
  cameraCut(img, stamp, true);
  const sample = cameraFrame(img, stamp);
  for (const a of players) {
    const p = positionAt(a);
    if (p && a.model && Math.abs(p.t - stamp) < 0.002) p.pan = sample;
  }
}
// Match only simultaneous observations. Never treat an inferred point as an extreme.
function chartSeries() {
  if (!comparing || !other) return [];
  const series = [];
  const a = selected.points,
    b = other.points;
  let j = 0;
  for (const p of a) {
    while (j < b.length && b[j].t < p.t - 0.001) j++;
    const q = b[j];
    if (!q || Math.abs(q.t - p.t) > 0.001) continue;
    series.push({
      t: p.t,
      gap: Math.hypot(
        (p.sourceX ?? (p.x * width) / raw.width) -
          (q.sourceX ?? (q.x * width) / raw.width),
        (p.sourceY ?? (p.y * height) / raw.height) -
          (q.sourceY ?? (q.y * height) / raw.height),
      ),
      inferred: !!(p.predicted || q.predicted),
      start: p.manual || q.manual || p.segmentStart || q.segmentStart,
    });
  }
  return series;
}
function configurePair() {
  if (players.length < 2) comparing = false;
  const opts = $("opponent");
  if (!players.includes(other) || other === selected) {
    const p = positionAt(selected);
    const rank = (a) => {
      const q = positionAt(a);
      return (
        (selected.team && a.team === selected.team ? 10000 : 0) +
        (p && q ? Math.hypot(p.x - q.x, p.y - q.y) : 5000)
      );
    };
    other = players
      .filter((a) => a !== selected)
      .sort((a, b) => rank(a) - rank(b))[0];
  }
  opts.replaceChildren();
  players.forEach((a, i) => {
    if (a !== selected)
      opts.add(
        new Option(
          (a.number ? "#" + a.number + " " : "") + a.name,
          i,
          false,
          a === other,
        ),
      );
  });
  $("duel").hidden = !comparing;
  setPressed("match", comparing);
  if (comparing) {
    $("first").textContent =
      (selected.number ? "#" + selected.number + " " : "") + selected.name;
    opts.style.color = other.color;
  }
}
function togglePair(next) {
  comparing = next && players.length > 1;
  if (comparing) $("solo").checked = false;
  else if (mode === "repeat") pause("Loop stopped.");
  configurePair();
  refresh();
  if (comparing)
    note(
      "Choose a second player below the film. Orange indicates an estimated position.",
    );
}
function studioControls() {
  $("follow").disabled = !ready || (!follow && !current() && !preRoll());
  $("match").disabled = !ready || players.length < 2;
  $("match").title =
    players.length < 2
      ? "Mark a second player to compare"
      : "Compare the selected player with another";
  $("drawMode").disabled = !ready || !!stream;
  $("drawMode").hidden = !!stream || endedFeed;
  $("snapshot").disabled = !ready;
  $("undoInk").disabled = !ink.some((s) => atInk(s));
  setPressed("repeat", mode === "repeat");
}
function atInk(s) {
  return Math.abs(s.t - stamp) < 0.016;
}
function frameInfo() {
  const m = positionAt(selected)?.pan;
  $("panState").textContent = !$("correct").checked
    ? "Original screen coordinates"
    : !m
      ? "Track a play to check camera motion."
      : !m.votes
        ? "Waiting for background agreement"
        : "Pan " +
          signed((m.x * width) / raw.width) +
          " x, " +
          signed((m.y * height) / raw.height) +
          " y px · " +
          m.votes +
          " patches";
  if (comparing) plotPair();
}
function signed(x) {
  return (Math.round(x) > 0 ? "+" : "") + Math.round(x);
}
function pairLink() {
  if (!comparing) return;
  const a = positionAt(selected),
    b = positionAt(other);
  if (!a || !b || Math.abs(a.t - b.t) > 0.001) return;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = "#031319";
  ctx.lineWidth = 2.6 / crop.z;
  ctx.stroke();
  ctx.setLineDash([5 / crop.z, 4 / crop.z]);
  ctx.strokeStyle = a.predicted || b.predicted ? "#ffad69" : "#ffffff";
  ctx.lineWidth = 1.6 / crop.z;
  ctx.stroke();
  ctx.restore();
}
function extremes(series) {
  let min, max;
  for (const p of series) {
    if (p.inferred) continue;
    if (!min || p.gap < min.gap) min = p;
    if (!max || p.gap > max.gap) max = p;
  }
  return { min, max };
}
function plotPair() {
  const data = chartSeries(),
    { min, max } = extremes(data),
    plot = $("plot"),
    g = plot.getContext("2d"),
    w = plot.width,
    h = plot.height;
  const point = data.findLast((p) => p.t <= stamp + 0.001);
  const shown = point && stamp - point.t < 0.055;
  $("nowGap").textContent = shown
    ? (point.inferred ? "≈ " : "") + Math.round(point.gap) + " px"
    : "— px";
  $("nowGap").style.color = shown && point.inferred ? "#ffad69" : "";
  $("chartRange").hidden = data.length < 2;
  $("plotHint").hidden = data.length > 1;
  $("plotHint").textContent =
    !selected.points.length || !other.points.length
      ? "Mark both helmets on the same frame."
      : "Track both players to chart their gap.";
  for (const [button, label, p] of [
    ["closest", "Closest", min],
    ["widest", "Widest", max],
  ]) {
    $(button).disabled = !!stream || !p || data.length < 2;
    $(button).textContent =
      label + (p && data.length > 1 ? " " + Math.round(p.gap) + " px" : "");
  }
  $("repeat").disabled = !!stream || data.length < 3;
  g.clearRect(0, 0, w, h);
  if (data.length < 2) return;
  const start = data[0].t,
    end = data.at(-1).t;
  const duration = Math.max(end - start, 0.001);
  let top = 1;
  for (const q of data) top = Math.max(top, q.gap);
  const X = (t) => ((t - start) / duration) * (w - 18) + 9,
    Y = (p) => h - 10 - (p.gap / top) * (h - 20);
  g.strokeStyle = "#395158";
  g.lineWidth = 1;
  for (let i = 1; i <= 3; i++) {
    g.beginPath();
    g.moveTo(0, (h * i) / 4);
    g.lineTo(w, (h * i) / 4);
    g.stroke();
  }
  let prev;
  for (const p of data) {
    if (prev && !p.start && p.t - prev.t < 0.24) {
      const uncertain = p.inferred || prev.inferred;
      g.beginPath();
      g.moveTo(X(prev.t), Y(prev));
      g.lineTo(X(p.t), Y(p));
      g.lineWidth = 4;
      g.strokeStyle = uncertain ? "#ffad69" : "#74e8e1";
      g.stroke();
      g.lineTo(X(p.t), h);
      g.lineTo(X(prev.t), h);
      g.fillStyle = uncertain ? "#ffad6926" : "#74e8e122";
      g.fill();
    }
    prev = p;
  }
  g.fillStyle = "#f9faf2";
  if (stamp >= start - 0.001 && stamp <= end + 0.055)
    g.fillRect(clamp(X(stamp), 2, w - 2) - 2, 0, 4, h);
  $("chartRange").textContent =
    start.toFixed(2) + " – " + end.toFixed(2) + " s";
  for (const p of [min, max])
    if (p) {
      g.beginPath();
      g.arc(X(p.t), Y(p), 6, 0, Math.PI * 2);
      g.fill();
    }
}
function drawInk() {
  for (const s of pending ? [...ink, pending] : ink) {
    if (!atInk(s)) continue;
    const [x, y] = s.pts[0],
      [u, z] = s.pts.at(-1);
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    if (s.tool === "zone") {
      ctx.ellipse(
        (x + u) / 2,
        (y + z) / 2,
        Math.abs(x - u) / 2,
        Math.abs(y - z) / 2,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = s.color + "33";
      ctx.fill();
    } else if (s.tool === "pen") {
      ctx.moveTo(x, y);
      for (const p of s.pts) ctx.lineTo(...p);
    } else {
      const d = Math.atan2(z - y, u - x),
        len = Math.min(23 / crop.z, Math.hypot(z - y, u - x) * 0.4);
      ctx.moveTo(x, y);
      ctx.lineTo(u, z);
      for (const side of [-0.52, 0.52]) {
        ctx.moveTo(u, z);
        ctx.lineTo(u - len * Math.cos(d + side), z - len * Math.sin(d + side));
      }
    }
    ctx.strokeStyle = "#071519bf";
    ctx.lineWidth = 8 / crop.z;
    ctx.stroke();
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 4 / crop.z;
    ctx.stroke();
    ctx.restore();
  }
}
function setDrawing(on) {
  if (on && (!ready || stream)) return;
  if (on) pause("Drag on the film to draw. The marks stay on this frame.");
  pending = null;
  inking = on;
  $("inkbar").hidden = !on;
  setPressed("drawMode", on);
  view.classList.toggle("sketch", on);
  if (!on) note("Drawing finished. Save the frame or resume playback.");
  if (ready) draw();
}
function inkPoint(e) {
  const r = view.getBoundingClientRect();
  return [
    clamp(
      crop.x + ((e.clientX - r.left) * view.width) / (r.width * crop.z),
      0,
      view.width,
    ),
    clamp(
      crop.y + ((e.clientY - r.top) * view.height) / (r.height * crop.z),
      0,
      view.height,
    ),
  ];
}
function downloadFrame() {
  if (!ready) return;
  const exportView = document.createElement("canvas"),
    g = exportView.getContext("2d");
  const w = (exportView.width = Math.max(960, view.width)),
    h = Math.round((view.height * w) / view.width);
  const withGraph = comparing && chartSeries().length > 1;
  const sampleClip = FilmLibrary.current;
  exportView.height = h + 78 + (withGraph ? 167 : 0) + (sampleClip ? 48 : 0);
  g.fillStyle = "#08171a";
  g.fillRect(0, 0, w, exportView.height);
  g.fillStyle = "#daff59";
  g.font = "bold 23px Arial";
  g.fillText("///  Read the Field", 18, 31);
  g.fillStyle = "white";
  g.font = "bold 17px monospace";
  g.textAlign = "right";
  g.fillText(stamp.toFixed(2) + " s", w - 18, 30);
  g.textAlign = "left";
  g.drawImage(view, 0, 46, w, h);
  let y = 46 + h;
  if (withGraph) {
    g.fillStyle = selected.color;
    g.font = "bold 20px Arial";
    const caption = (a) =>
      [a.number ? "#" + a.number : "", a.name, a.position]
        .filter(Boolean)
        .join(" ");
    const tw = Math.min(g.measureText(caption(selected)).width, (w - 340) / 2);
    g.fillText(caption(selected), 18, y + 31, tw);
    g.fillStyle = "#a4baba";
    g.fillText("vs", tw + 28, y + 31);
    g.fillStyle = other.color;
    g.fillText(caption(other), tw + 60, y + 31, (w - 340) / 2);
    g.textAlign = "right";
    g.fillStyle = "#fff";
    g.fillText("Helmet gap  " + $("nowGap").textContent, w - 18, y + 31);
    g.textAlign = "left";
    g.fillStyle = "#13292d";
    g.fillRect(18, y + 46, w - 36, 85);
    g.drawImage($("plot"), 18, y + 46, w - 36, 85);
    g.fillStyle = "#c4d9d8";
    g.font = "bold 15px monospace";
    g.fillText($("chartRange").textContent, 18, y + 154);
    g.textAlign = "right";
    g.fillText(
      $("closest").textContent +
        "   /   " +
        $("widest").textContent +
        "   ·   Estimates excluded",
      w - 18,
      y + 154,
    );
    g.textAlign = "left";
    y += 167;
  }
  g.fillStyle = "#d5e4df";
  g.font = "15px Arial";
  g.fillText(
    "Image coordinates  •  Orange dashes indicate estimates  •  " +
      ($("correct").checked ? "Pan correction enabled" : "Original trails"),
    18,
    y + 21,
    w - 36,
  );
  if (sampleClip) {
    g.font = "14px Arial";
    g.fillText(
      [
        sampleClip.name,
        sampleClip.author,
        "Edited, muted and annotated",
        sampleClip.rights,
        sampleClip.terms,
      ].join(" · "),
      18,
      y + 43,
      w - 36,
    );
    g.fillText(sampleClip.src, 18, y + 63, w - 36);
  }
  exportView.toBlob((blob) => {
    if (!blob) {
      note("Could not create the PNG.");
      return;
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "read-the-field-" + Date.now() + ".png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  });
}
function setupStudio() {
  $("follow").onclick = () => {
    follow = !follow;
    setPressed("follow", follow);
    if (follow) selected.visible = true;
    refresh();
  };
  $("correct").onchange = refresh;
  $("snapshot").onclick = downloadFrame;
  $("drawMode").onclick = () => setDrawing(!inking);
  $("doneInk").onclick = () => setDrawing(false);
  for (const b of document.querySelectorAll("[data-tool]"))
    b.onclick = () => {
      tool = b.dataset.tool;
      for (const btn of document.querySelectorAll("[data-tool]"))
        btn.setAttribute("aria-pressed", String(b === btn));
    };
  view.addEventListener("pointerdown", (e) => {
    if (!inking || pending || e.button !== 0 || v.seeking) return;
    e.preventDefault();
    view.setPointerCapture(e.pointerId);
    pending = {
      id: e.pointerId,
      t: stamp,
      tool,
      color: $("inkColor").value,
      pts: [inkPoint(e)],
    };
  });
  view.addEventListener("pointermove", (e) => {
    if (pending?.id !== e.pointerId) return;
    pending.pts.push(inkPoint(e));
    draw();
  });
  view.addEventListener("pointerup", (e) => {
    if (pending?.id !== e.pointerId) return;
    pending.pts.push(inkPoint(e));
    ink.push(pending);
    pending = null;
    draw();
  });
  view.addEventListener("pointercancel", () => {
    pending = null;
    if (ready) draw();
  });
  $("undoInk").onclick = () => {
    const i = ink.findLastIndex(atInk);
    if (i >= 0) {
      ink.splice(i, 1);
      draw();
    }
  };
  $("match").onclick = () => togglePair(!comparing);
  $("opponent").onchange = (e) => {
    other = players[Number(e.target.value)];
    configurePair();
    refresh();
  };
  $("closest").onclick = () => move(extremes(chartSeries()).min.t);
  $("widest").onclick = () => move(extremes(chartSeries()).max.t);
  $("plot").onclick = (e) => {
    if (!ready || stream) return;
    const data = chartSeries();
    if (!data.length) return;
    const r = e.currentTarget.getBoundingClientRect(),
      time =
        data[0].t +
        clamp((((e.clientX - r.left) / r.width) * 1200 - 9) / 1182, 0, 1) *
          (data.at(-1).t - data[0].t);
    const p = data.reduce(
      (a, q) => (!a || Math.abs(q.t - time) < Math.abs(a.t - time) ? q : a),
      null,
    );
    if (p) move(p.t);
  };
  $("repeat").onclick = () => {
    if (mode === "repeat") {
      pause("Loop paused.");
      return;
    }
    const data = chartSeries();
    if (!data.length) return;
    const left = data[0].t,
      right = data.at(-1).t;
    const start = clamp(stamp - 0.5, left, Math.max(left, right - 1));
    loopBounds = { start, end: Math.min(start + 1, right) };
    run("repeat");
  };
}
