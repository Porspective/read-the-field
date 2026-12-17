import { measure, compare, at, cut } from "./route-search.mjs";

const el = (id) => document.getElementById(id);
const field = el("field"),
  select = el("choice");
const colors = ["#daff59", "#7eeaff", "#ffa579"];
const letters = ["Q", "1", "2"];
const examples = [
  [1993, "Tyreek Hill"],
  [1464, "Rob Gronkowski"],
  [4273, "Travis Kelce"],
  [2524, "Demetrius Harris"],
  [2219, "Tyreek Hill"],
];
let rows,
  source,
  mode = "time",
  matches,
  tracks,
  span,
  common,
  maximum,
  pos;
let drawMode = false,
  pointer = null,
  stroke = [],
  sketch = null,
  playing = false,
  anim,
  example = 0;
const short = (t) => t.split(" ").at(-1);
const unit = () => (mode === "time" ? "s" : "yd");
const fmt = (n) => n.toFixed(1) + " " + unit();
function item(tag, str, cls) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  n.textContent = str;
  return n;
}
function routeLine(r, i, m) {
  const line = item(i ? "button" : "div", "", "match");
  line.style.setProperty("--color", colors[i]);
  const name = item("span", "");
  name.append(
    item("b", r.name),
    item(
      "small",
      r.play
        ? r.team +
            " · Q" +
            r.q +
            " " +
            r.clock +
            " · " +
            r.role +
            (m?.mirrored ? " · mirrored" : "")
        : fmt(span) + " drawn",
    ),
  );
  line.append(item("i", letters[i]), name);
  if (m) {
    line.append(item("strong", m.rms.toFixed(2) + " yd"));
    line.title = "Use this route as the new starting point";
    line.setAttribute(
      "aria-label",
      "Search from " + r.name + ", " + r.team + " Q" + r.q + " " + r.clock,
    );
    line.onclick = () => choose(r);
  }
  return line;
}
function stop() {
  playing = false;
  cancelAnimationFrame(anim);
  el("go").textContent = "Replay";
}
function choose(row) {
  source = row;
  select.value = row.play ? String(rows.indexOf(row)) : "sketch";
  if (!row.play) mode = "shape";
  endDrawing();
  search();
}
function search() {
  stop();
  const track = measure(source.points, mode);
  span = !source.play ? track.end : mode === "time" ? 1.5 : 6;
  matches = compare(source, rows, { mode, span, reflect: el("flip").checked });
  tracks = [{ track, row: source }, ...matches.slice(0, 2)];
  common = Math.min(...tracks.map((x) => x.track.end));
  maximum = Math.max(...tracks.map((x) => x.track.end));
  el("time").disabled = !source.play;
  el("time").setAttribute("aria-pressed", mode === "time");
  el("shape").setAttribute("aria-pressed", mode === "shape");
  el("shape").textContent = source.play ? "First 6 yd" : "Drawn length";
  el("base").replaceChildren(...routeLine(source, 0).childNodes);
  el("base").style.setProperty("--color", colors[0]);
  el("matchTitle").textContent = "Closest plays · RMS error";
  el("results").replaceChildren(
    ...tracks.slice(1).map((m, i) => routeLine(m.row, i + 1, m)),
  );
  const story = el("story");
  if (matches.length && source.play) {
    const [a, b] = tracks.map((x) => at(x.track, common));
    const gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
    story.replaceChildren(
      item("b", gap.toFixed(1) + " yd apart"),
      short(source.name) +
        " and " +
        short(matches[0].row.name) +
        (mode === "shape" ? " after each traveled " : " at ") +
        fmt(common) +
        (mode === "shape" ? "" : " after the snap") +
        ", measured from the same start.",
    );
  } else if (matches.length) {
    story.replaceChildren(
      item("b", matches.length + " plays"),
      "With enough movement to compare your sketch. Select a match to search from that play.",
    );
  } else
    story.textContent =
      "No route traveled that far before release. Draw a shorter path.";
  el("chartNote").textContent =
    "Matched over " +
    fmt(span) +
    (mode === "shape" ? " traveled. " : ". ") +
    "Each line ends at release. Grid in yards.";
  paint(common);
}
function node(name, attrs = {}, text) {
  const n = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text != null) n.textContent = text;
  field.append(n);
  return n;
}
const line = (x1, y1, x2, y2, stroke, width = 1, extra = {}) =>
  node("line", { x1, y1, x2, y2, stroke, "stroke-width": width, ...extra });
const label = (x, y, t, fill = "#a7c7c5", size = 17, anchor = "start") =>
  node(
    "text",
    {
      x,
      y,
      fill,
      "font-size": size,
      "font-family": "Menlo,monospace",
      "font-weight": 650,
      "text-anchor": anchor,
    },
    t,
  );
function grid(scale, ox, oy) {
  field.replaceChildren();
  const delta = scale * 5;
  for (
    let i = Math.ceil((oy - 480) / delta);
    i <= Math.floor(oy / delta);
    i++
  ) {
    const y = oy - i * delta;
    if (i % 2 === 0)
      node("rect", {
        x: 0,
        y: y - delta,
        width: 640,
        height: delta,
        fill: "#103836",
      });
    line(0, y, 640, y, i === 0 ? "#629089" : "#315950", i === 0 ? 2 : 1);
    if (y < 19 || y > 462) continue;
    label(17, y + 6, String(i * 5), "#8ab0a6", 17);
    label(623, y + 6, String(i * 5), "#8ab0a6", 17, "end");
  }
  for (let y = oy % scale; y < 480; y += scale)
    for (const x of [66, 574]) line(x - 4, y, x + 4, y, "#688a80", 1.5);
  line(ox, 0, ox, 480, "#83aca480", 1.3, { "stroke-dasharray": "5 9" });
  return ([x, y]) => [ox + scale * x, oy - scale * y];
}
function poly(points, color, width, dash) {
  node("polyline", {
    points: points.map((p) => p.join(",")).join(" "),
    fill: "none",
    stroke: color,
    "stroke-width": width,
    "stroke-linejoin": "round",
    "stroke-linecap": "round",
    "stroke-dasharray": dash || "none",
  });
}
function paint(progress) {
  pos = progress;
  el("seek").value = Math.round((progress * 1000) / maximum);
  el("now").textContent = fmt(progress);
  el("seek").setAttribute("aria-valuetext", fmt(progress));
  const pts = tracks.flatMap(({ track }) =>
    cut(track, Math.max(common, progress)),
  );
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]);
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.max(...ys),
    bottom = Math.min(...ys);
  const scale = Math.min(
    440 / Math.max(1, right - left),
    362 / Math.max(1, top - bottom),
    42,
  );
  const ox = 320 - ((left + right) * scale) / 2,
    oy = 238 + ((top + bottom) * scale) / 2;
  const point = grid(scale, ox, oy);
  field.setAttribute(
    "aria-label",
    tracks.map((x) => x.row.name).join(", ") +
      " at " +
      fmt(progress) +
      " from a common start. Positive yards are upfield.",
  );
  const ends = [];
  for (let i = tracks.length - 1; i >= 0; i--) {
    const { track } = tracks[i];
    const path = cut(track, progress).map(point);
    poly(path, "#062022", 11);
    poly(path, colors[i], 6, i === 2 ? "15 7" : i === 1 ? "4 8" : null);
    ends[i] = path.at(-1);
    if (progress > span + 0.01) {
      const [x, y] = point(at(track, span));
      node("circle", {
        cx: x,
        cy: y,
        r: 6,
        fill: "#103836",
        stroke: colors[i],
        "stroke-width": 3,
      });
    }
  }
  node("circle", {
    cx: ox,
    cy: oy,
    r: 9,
    stroke: "#fff",
    "stroke-width": 3,
    fill: "#0b2425",
  });
  const boxes = [];
  for (const [i, [x, y]] of ends.entries()) {
    const r = tracks[i].row;
    const s = !r.play
      ? "SKETCH"
      : short(r.name).toUpperCase() +
        (tracks.some((x, j) => i !== j && x.row.name === r.name)
          ? " " + letters[i]
          : "");
    const w = s.length * 12 + 30;
    if (progress < 0.02) continue;
    const xSide = x < 335 ? -1 : 1;
    let box;
    for (const offset of [0, -42, 42, -84, 84, -126, 126, -168, 168]) {
      for (const side of [xSide, -xSide]) {
        const l = side > 0 ? x + 20 : x - 20 - w,
          t = y - 17 + offset;
        if (l < 4 || l + w > 636 || t < 3 || t > 443) continue;
        if (
          boxes.some(
            (b) =>
              l < b.l + b.w + 4 &&
              l + w > b.l - 4 &&
              t < b.t + 38 &&
              t + 38 > b.t,
          )
        )
          continue;
        if (
          ends.some(
            ([a, b]) =>
              a > l - 14 && a < l + w + 14 && b > t - 12 && b < t + 46,
          )
        )
          continue;
        box = { l, t, w, side };
        break;
      }
      if (box) break;
    }
    if (box) {
      boxes.push(box);
      const { l, t, side } = box;
      line(x, y, side > 0 ? l : l + w, t + 17, colors[i], 1.8);
      node("rect", {
        x: l,
        y: t,
        width: w,
        height: 34,
        rx: 5,
        fill: "#071d20",
        stroke: colors[i],
      });
      label(l + w / 2, t + 24, s, colors[i], 19, "middle");
    }
  }
  for (let i = ends.length - 1; i >= 0; i--) {
    const [cx, cy] = ends[i];
    node("circle", {
      cx,
      cy,
      r: 10,
      fill: colors[i],
      stroke: "#08171a",
      "stroke-width": 3,
    });
  }
  if (progress === 0) label(ox, oy - 22, "START", "#fff", 18, "middle");
}
function playback() {
  if (playing) {
    stop();
    el("go").textContent = "Resume";
    return;
  }
  if (el("go").textContent !== "Resume" || pos >= maximum) paint(0);
  const start = performance.now(),
    from = pos;
  const duration = mode === "time" ? 1000 : 5000 / maximum;
  playing = true;
  el("go").textContent = "Pause";
  function step(t) {
    if (!playing) return;
    const progress = Math.min(
      maximum,
      from + Math.max(0, t - start) / duration,
    );
    paint(progress);
    if (progress < maximum) anim = requestAnimationFrame(step);
    else stop();
  }
  anim = requestAnimationFrame(step);
}
function endDrawing() {
  drawMode = false;
  pointer = null;
  field.classList.remove("drawing");
  el("draw").querySelector("span").textContent = "Draw a route";
  el("prompt").hidden = true;
  el("go").disabled =
    el("seek").disabled =
    el("shape").disabled =
    el("flip").disabled =
      false;
}
function startDrawing() {
  if (drawMode) {
    endDrawing();
    search();
    return;
  }
  stop();
  drawMode = true;
  el("go").disabled =
    el("seek").disabled =
    el("shape").disabled =
    el("time").disabled =
    el("flip").disabled =
      true;
  el("now").textContent = "0 yd";
  el("seek").value = 0;
  field.classList.add("drawing");
  field.setAttribute(
    "aria-label",
    "Draw one path on the grid. Five yards per stripe.",
  );
  el("draw").querySelector("span").textContent = "Cancel";
  el("chartNote").textContent =
    "One line every 5 yd. Draw 3 to 25 yd. The search starts when you lift your finger.";
  resetGrid();
}
function resetGrid() {
  grid(16, 320, 400);
  el("prompt").textContent = "Drag from anywhere. Up is downfield.";
  el("prompt").hidden = false;
}
function trace(e) {
  const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(
    field.getScreenCTM().inverse(),
  );
  const p = [Math.max(0, Math.min(640, x)), Math.max(0, Math.min(480, y))];
  const last = stroke.at(-1);
  if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 3) return;
  stroke.push(p);
  if (last) line(...last, ...p, colors[0], 6, { "stroke-linecap": "round" });
  else node("circle", { cx: p[0], cy: p[1], r: 9, fill: colors[0] });
  el("now").textContent = (measure(stroke).end / 16).toFixed(1) + " yd";
}
field.onpointerdown = (e) => {
  if (!drawMode || pointer !== null || e.button !== 0) return;
  pointer = e.pointerId;
  field.setPointerCapture(pointer);
  resetGrid();
  el("prompt").hidden = true;
  stroke = [];
  trace(e);
};
field.onpointermove = (e) => {
  if (e.pointerId === pointer) trace(e);
};
field.onpointercancel = (e) => {
  if (e.pointerId === pointer) {
    pointer = null;
    el("now").textContent = "0 yd";
    resetGrid();
  }
};
field.onpointerup = (e) => {
  if (e.pointerId !== pointer) return;
  trace(e);
  pointer = null;
  const points = stroke.map(([x, y]) => [
    (x - stroke[0][0]) / 16,
    (stroke[0][1] - y) / 16,
  ]);
  const len = measure(points).end;
  if (len < 3 || len > 25) {
    el("prompt").hidden = false;
    el("prompt").textContent =
      len < 3 ? "Too short. Try at least 3 yd." : "Too long. Try up to 25 yd.";
    return;
  }
  sketch = { points, name: "Your sketch" };
  if (!select.querySelector("[value=sketch]"))
    select.prepend(new Option("Your sketch", "sketch"));
  choose(sketch);
};
function next() {
  const [pid, name] = examples[example];
  choose(rows.find((r) => r.play === pid && r.name === name));
  example = (example + 1) % examples.length;
}
async function start() {
  const r = await fetch("routes.json");
  if (!r.ok) throw Error("Unable to load");
  rows = await r.json();
  rows.forEach((r, i) =>
    select.add(
      new Option(
        r.name + " · " + r.team + " · Q" + r.q + " " + r.clock,
        String(i),
      ),
    ),
  );
  select.onchange = () =>
    choose(select.value === "sketch" ? sketch : rows[Number(select.value)]);
  el("another").onclick = next;
  el("draw").onclick = startDrawing;
  for (const type of ["shape", "time"])
    el(type).onclick = () => {
      mode = type;
      search();
    };
  el("flip").onchange = search;
  el("seek").oninput = (e) => {
    stop();
    paint((+e.target.value / 1000) * maximum);
    el("go").textContent = "Resume";
  };
  el("go").onclick = playback;
  next();
  el("loading").hidden = true;
  el("desk").hidden = false;
}
start().catch(() => {
  const reload = item("button", "Try again");
  reload.onclick = () => location.reload();
  el("loading").replaceChildren("The route library couldn’t load. ", reload);
});
