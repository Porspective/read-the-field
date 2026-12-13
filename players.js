"use strict";
const palette = {
  Lime: "#daff59",
  Coral: "#ff8580",
  Cyan: "#65ecff",
  Gold: "#ffcd56",
  Purple: "#c6acff",
  White: "#fffef4",
};
let players = [],
  selected,
  creating = false;
function player(
  name,
  number = "",
  position = "",
  team = "",
  index = 0,
  small = false,
) {
  return {
    name,
    number,
    position,
    team,
    small,
    color: Object.values(palette)[index % Object.keys(palette).length],
    style: "ring",
    visible: true,
    points: [],
    model: null,
    lost: false,
  };
}
function positionAt(a, t = stamp) {
  const list = a.points;
  let lo = 0,
    hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid].t <= t + 0.001) lo = mid + 1;
    else hi = mid;
  }
  const p = list[lo - 1];
  if (!p || p.archived) return null;
  if (t - p.t < 0.055) return p;
  const q = list[lo];
  // Review can land between saved frames on a slower device. Show only
  // short, bounded gaps inside one path. Never write these to the history.
  if (!q || q.archived || q.manual || q.segmentStart || q.t - p.t > 0.21)
    return null;
  const fraction = (t - p.t) / (q.t - p.t);
  return {
    x: Math.round(p.x + (q.x - p.x) * fraction),
    y: Math.round(p.y + (q.y - p.y) * fraction),
    t,
    predicted: true,
    interpolated: true,
    preview: true,
  };
}
function markHelmet(a, x, y, img) {
  GameRoom.segment(a);
  const p = {
    x: clamp(Math.round(x), 10, raw.width - 11),
    y: clamp(Math.round(y), 10, raw.height - 11),
    t: stamp,
    error: 0,
    manual: true,
  };
  a.points = a.points.filter((q) => q.t < stamp - 0.001);
  a.points.push(p);
  a.visible = true;
  anchor(a, p, img);
}
function anchor(a, p, img) {
  a.lost = false;
  // The guided example and the distant-player profile use the fine
  // helmet tracker. Normal marks also use shoulder motion and camera pan.
  const fine = a.small || !$("story").hidden;
  const Matcher = overheadView
    ? Overhead.Track
    : fine
      ? FeatureTrack
      : FieldTrack;
  a.model = new Matcher(
    img,
    raw.width,
    raw.height,
    p.x,
    p.y,
    p.t,
    fine && !overheadView ? a.small : p.height || a.auto?.height || a.scaleHint,
    a.auto?.upper ?? a.overheadSide,
    a.auto?.strongInk ?? a.overheadInk,
  );
}
function startPlayers(example = false) {
  players = example
    ? [
        player("Romello Brinson", "3", "WR", "SMU", 0),
        player("Jabari Mack", "4", "DB", "LOU", 1),
        player("Yamir Knight", "8", "WR", "SMU", 2, true),
        player("Kevin Jennings", "7", "QB", "SMU", 3),
      ]
    : [player("Player 1")];
  $("story").hidden = !example;
  $("collegeRead").hidden = !example;
  $("buildCue").hidden = example;
  $("boardTitle").textContent = example
    ? "See the 11 earlier SMU third downs"
    : "Predict a play · Quick read or full NFL model";
  if (example) {
    const img = pixels();
    [
      [642, 228],
      [619, 227],
      [573, 151],
      [791, 168],
    ].forEach(([x, y], i) => markHelmet(players[i], x, y, img));
  }
  $("solo").checked = false;
  choose(players[0]);
}
function choose(a, reveal = true) {
  if (comparing && a === other) other = selected;
  selected = a;
  configurePair();
  if (reveal) selected.visible = true;
  document.documentElement.style.setProperty("--player", a.color);
  const list = $("roster");
  const scroll = list.scrollTop;
  list.replaceChildren();
  for (const [i, entry] of players.entries()) {
    if (entry.auto && !entry.edited) entry.name = "Track " + (i + 1);
    const row = document.createElement("div");
    row.className = "person" + (entry === a ? " selected" : "");
    row.style.setProperty("--player", entry.color);
    const pick = document.createElement("button"),
      eye = document.createElement("button");
    pick.setAttribute("aria-pressed", String(entry === a));
    pick.innerHTML = "<b></b><span></span>";
    pick.children[0].textContent = entry.number || "T" + (i + 1);
    pick.children[1].textContent = entry.name;
    pick.title = entry.name;
    entry.status = document.createElement("small");
    pick.children[1].append(entry.status);
    pick.onclick = () => {
      Pick.focus(entry);
      entry.button.focus({ preventScroll: true });
    };
    entry.button = pick;
    eye.className = "visibility";
    eye.innerHTML =
      '<svg viewBox="0 0 24 24"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M3 3l18 18"/></svg>';
    entry.eye = eye;
    eye.onclick = () => {
      $("solo").checked = false;
      const shown = visible(entry);
      if (comparing) togglePair(false);
      entry.visible = !shown;
      refresh();
    };
    row.append(pick, eye);
    list.append(row);
  }
  list.scrollTop = scroll;
  if (reveal) {
    const row = a.button.parentElement,
      dy = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
    if (dy < 0) list.scrollTop += dy;
    else if (dy + row.offsetHeight > list.clientHeight)
      list.scrollTop += dy + row.offsetHeight - list.clientHeight;
  }
  $("add").disabled = players.length >= Vision.capacity;
  $("add").title =
    players.length >= Vision.capacity ? "22 players maximum" : "Add a player";
  for (const b of document.querySelectorAll("#colors button"))
    b.setAttribute("aria-pressed", String(b.dataset.color === a.color));
  for (const b of document.querySelectorAll("#styles button"))
    b.setAttribute("aria-pressed", String(b.dataset.style === a.style));
  refresh();
}
function refresh() {
  for (const a of players) {
    const shown = visible(a);
    a.eye.setAttribute("aria-pressed", String(shown));
    a.eye.title = (shown ? "Hide " : "Show ") + a.name;
    a.eye.setAttribute("aria-label", a.eye.title);
    a.eye.querySelector(".slash").style.display = shown ? "none" : "";
  }
  if (ready) draw();
  else {
    controls();
    inspectTrack();
  }
}
function visible(a) {
  if (comparing) return a === selected || a === other;
  return $("solo").checked ? a === selected : a.visible;
}
function editPlayer(add) {
  if (!stream && mode !== "idle") pause("Paused for player details.");
  Pick.clear();
  creating = add;
  const a = add ? player("") : selected;
  $("formTitle").textContent = add ? "Add player" : "Edit player";
  $("playerName").value = a.name;
  for (const id of ["number", "position", "team"]) $(id).value = a[id];
  $("profile").value = a.small ? "small" : "auto";
  $("remove").hidden = add || players.length === 1;
  $("formHint").textContent = add
    ? "After saving, tap this player’s helmet on the film."
    : "A new profile takes effect on the next mark. Removing a player also deletes their path.";
  $("editor").showModal();
}
function setupPanel() {
  for (const [name, color] of Object.entries(palette)) {
    const b = document.createElement("button");
    b.title = name;
    b.setAttribute("aria-label", name);
    b.dataset.color = color;
    b.style.setProperty("--swatch", color);
    b.onclick = () => {
      selected.color = color;
      choose(selected);
    };
    $("colors").append(b);
  }
  for (const b of document.querySelectorAll("#styles button"))
    b.onclick = () => {
      selected.style = b.dataset.style;
      choose(selected);
    };
  for (const id of ["trail", "names", "dim", "solo"]) $(id).onchange = refresh;
  $("solo").onchange = () => {
    if (comparing) togglePair(false);
    else refresh();
  };
  $("edit").onclick = () => editPlayer(false);
  $("add").onclick = () => editPlayer(true);
  $("cancel").onclick = () => $("editor").close();
  $("remove").onclick = () => {
    if (players.length <= 1 || creating) return;
    players.splice(players.indexOf(selected), 1);
    $("editor").close();
    choose(players[0]);
  };
  $("playerForm").onsubmit = (e) => {
    e.preventDefault();
    const name = $("playerName").value.trim();
    if (!name) {
      $("playerName").focus();
      return;
    }
    const a = creating ? player(name, "", "", "", players.length) : selected;
    a.edited = true;
    a.name = name;
    for (const id of ["number", "position", "team"])
      a[id] = $(id).value.trim().toUpperCase();
    a.small = $("profile").value === "small";
    if (creating) players.push(a);
    $("editor").close();
    choose(a);
    if (creating) note("Tap " + name + "’s helmet to start a new path.");
  };
  $("history").onclick = (e) => {
    if (!ready || stream) return;
    const r = e.currentTarget.getBoundingClientRect();
    move((v.duration * (e.clientX - r.left)) / r.width);
  };
  $("gap").onclick = () => {
    const gaps = selected.points.filter(
      (p, i, pts) => p.predicted && !pts[i - 1]?.predicted,
    );
    const gap = gaps.find((p) => p.t > stamp + 0.01) || gaps[0];
    if (gap) move(gap.t);
  };
}
function record(a, p) {
  const pts = a.points;
  // Review can use both sides of the gap. Keep these rows explicitly estimated.
  if (p.recovered && !p.segmentStart) {
    const prev = pts.findLast((q) => !q.predicted);
    if (prev)
      for (let i = pts.length - 1; pts[i]?.predicted; i--) {
        const q = pts[i],
          f = (q.t - prev.t) / (p.t - prev.t);
        q.x = Math.round(prev.x + f * (p.x - prev.x));
        q.y = Math.round(prev.y + f * (p.y - prev.y));
        q.interpolated = true;
      }
  }
  if (a.auto) {
    p.height = a.auto.height;
    p.light = a.auto.light;
  }
  pts.push(p);
}
function highlight() {
  const active = players
    .filter((a) => {
      const p = positionAt(a);
      return (
        visible(a) &&
        p &&
        p.x >= crop.x &&
        p.y >= crop.y &&
        p.x < crop.x + view.width / crop.z &&
        p.y < crop.y + view.height / crop.z
      );
    })
    .sort((a, b) => Number(a === selected) - Number(b === selected));
  const factor = clamp(view.width / Math.max(1, view.clientWidth), 1, 2.3);
  if ($("dim").checked && active.length) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, view.width, view.height);
    const p = positionAt(selected);
    if (p && visible(selected))
      ctx.ellipse(p.x, p.y + 15, 40, 60, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(2,10,12,.55)";
    ctx.fill("evenodd");
    ctx.restore();
  }
  pairLink();
  const captions = [];
  for (const a of active) {
    const p = positionAt(a),
      { x, y } = p,
      focused = a === selected,
      compact = active.length > 7 && !focused,
      r = overheadView
        ? (focused ? 15 : 10) / Math.sqrt(crop.z)
        : compact
          ? (8 + 1.8 * (factor - 1)) / Math.sqrt(crop.z)
          : (a.small ? 10 : 14) + 3 * (factor - 1);
    const color = p.predicted ? "#ffad69" : a.color;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const stroke = (c, w = 2) => {
      w /= Math.sqrt(crop.z);
      ctx.strokeStyle = "#051617dd";
      ctx.lineWidth = w + 2.5 / crop.z;
      ctx.stroke();
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.stroke();
    };
    const trail = $("trail").value;
    if (trail !== "0" && (!compact || trail === "all")) {
      const first =
        a.points.findLast((q) => q.segmentStart && q.t <= p.t)?.t || 0;
      const start = Math.max(
        first,
        trail === "all" ? 0 : stamp - Number(trail),
      );
      const locked = $("correct").checked && p.pan?.votes;
      let prev = null,
        dashed = false;
      ctx.beginPath();
      const flush = () => {
        ctx.setLineDash(dashed ? [5, 5] : []);
        stroke(dashed ? "#ffad69" : a.color, focused ? 3 : 2);
        ctx.beginPath();
      };
      for (const sample of a.points) {
        if (sample.t > p.t) break;
        if (
          sample.archived ||
          sample.t < start ||
          (locked && sample.pan?.id !== p.pan.id)
        )
          continue;
        const q = locked
          ? {
              x: sample.x + p.pan.x - sample.pan.x,
              y: sample.y + p.pan.y - sample.pan.y,
              manual: sample.manual,
              predicted: sample.predicted,
            }
          : sample;
        if (sample.segmentStart || q.manual || !prev) {
          ctx.moveTo(q.x, q.y);
        } else {
          const guessed = !!(q.predicted || prev.predicted);
          if (guessed !== dashed) {
            flush();
            dashed = guessed;
            ctx.moveTo(prev.x, prev.y);
          }
          ctx.lineTo(q.x, q.y);
        }
        prev = q;
      }
      flush();
    }
    ctx.setLineDash(p.predicted ? [5, 5] : []);
    ctx.beginPath();
    if (overheadView && a.style === "spot") {
      ctx.ellipse(x, y, r * 1.2, r * 1.2, 0, 0, Math.PI * 2);
      ctx.fillStyle = color + "55";
      ctx.fill();
    } else if (a.style === "box") {
      for (const i of [-1, 1])
        for (const j of [-1, 1]) {
          const xx = x + i * (r + 3),
            yy = overheadView ? y + j * (r + 3) : y + 14 + j * (r + 17);
          ctx.moveTo(xx - 9 * i, yy);
          ctx.lineTo(xx, yy);
          ctx.lineTo(xx, yy - 11 * j);
        }
    } else if (a.style === "arrow") {
      for (const off of [10, 20]) {
        ctx.moveTo(x - 10, y - off - 10);
        ctx.lineTo(x, y - off);
        ctx.lineTo(x + 10, y - off - 10);
      }
    } else if (a.style === "spot") {
      ctx.ellipse(
        x,
        y + (a.small ? 27 : 49),
        r * 1.65,
        r * 0.48,
        0,
        0,
        Math.PI * 2,
      );
      ctx.fillStyle = color + "55";
      ctx.fill();
    } else ctx.arc(x, y, r, 0, 2 * Math.PI);
    stroke(color, focused ? 3.4 : 2.3);
    ctx.setLineDash([]);
    if (!overheadView && compact && $("names").checked && a.style === "ring") {
      ctx.fillStyle = "#041416dc";
      ctx.fill();
      ctx.fillStyle = color;
      ctx.font = "bold " + r * 1.3 + "px Arial";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        a.number || String(players.indexOf(a) + 1),
        x,
        y + 0.5,
        r * 1.65,
      );
    } else if (!compact && $("names").checked) {
      const size = clamp(13 * factor, 12, 25) / Math.pow(crop.z, 0.78),
        tiny = view.clientWidth < 560 && !follow;
      ctx.font = "bold " + size + "px Arial";
      const text =
        (a.number ? "#" + a.number + " " : "") +
        (tiny && !focused && a.number
          ? ""
          : a.name.split(/\s+/).at(-1).slice(0, 14)) +
        (p.predicted ? " ?" : "");
      const w = Math.min(
          view.width,
          Math.ceil(ctx.measureText(text.trim()).width) + 16 / crop.z,
        ),
        h = size + 10 / crop.z;
      const near = active
        .map((b) => positionAt(b))
        .filter(
          (q) => q !== p && Math.abs(q.y - y) < 48 && Math.abs(q.x - x) < 125,
        )
        .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
      const alignLeft = near
        ? near.x > x
        : x < crop.x + (view.width / crop.z) * 0.52;
      let left = clamp(x + (alignLeft ? -w - 25 : 25), 1, view.width - w - 1),
        top = clamp(
          y - h - (a.style === "arrow" ? 45 : 28),
          1,
          view.height - h - 1,
        );
      for (
        let attempt = 0;
        attempt < 8 &&
        captions.some(
          (c) =>
            left < c.x + c.w + 4 &&
            left + w + 4 > c.x &&
            top < c.y + c.h + 4 &&
            top + h + 4 > c.y,
        );
        attempt++
      ) {
        if (attempt === 0)
          left = clamp(x + (left < x ? 25 : -w - 25), 1, view.width - w - 1);
        else
          top =
            top > h + 6 ? top - h - 5 : clamp(y + 53, 1, view.height - h - 1);
      }
      left = clamp(left, crop.x + 1, crop.x + view.width / crop.z - w - 1);
      top = clamp(top, crop.y + 1, crop.y + view.height / crop.z - h - 1);
      captions.push({
        a,
        x: left,
        y: top,
        w,
        h,
        color,
        text: text.trim(),
        font: ctx.font,
      });
      ctx.beginPath();
      ctx.moveTo(x, y - (a.style === "arrow" ? 30 : r));
      ctx.lineTo(clamp(x, left + 5, left + w - 5), top + h / 2);
      stroke(color, 1.6);
    }
    ctx.restore();
  }
  Pick.labels(captions);
  // Keep route trails behind every nameplate, including during a crossing.
  ctx.save();
  for (const { x, y, w, h, color, text, font } of captions) {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#071719";
    ctx.textBaseline = "middle";
    ctx.fillText(
      text,
      x + 8 / crop.z,
      y + h / 2 + 0.5,
      Math.max(1, w - 16 / crop.z),
    );
  }
  ctx.restore();
}
// Use the tracks at the displayed timestamp, even in Solo or Compare mode.
function formationAt(t = stamp) {
  const observed = [];
  let estimates = 0;
  for (const a of players) {
    const p = positionAt(a, t);
    if (!p) continue;
    if (p.predicted) {
      estimates++;
      continue;
    }
    observed.push({ x: p.x, y: p.y, h: p.height, light: p.light });
  }
  if (overheadView)
    return {
      n: observed.filter(
        (p, i) =>
          !observed
            .slice(0, i)
            .some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 7),
      ).length,
      estimates,
      gun: -1,
    };
  return { ...Vision.formation(observed, raw.width), estimates };
}
function showLineup() {
  const strip = $("lineup");
  strip.hidden = !ready || !$("story").hidden;
  if (strip.hidden) return;
  const { n, estimates, gun } = formationAt();
  const label = n + " / " + Vision.capacity + " tracked";
  const detail = [
    estimates ? estimates + " estimated" : "",
    n < Vision.capacity ? "Partial view" : "Check all markers",
    overheadView
      ? "Overhead"
      : gun === 1
        ? "Possible shotgun"
        : n >= 8
          ? "Alignment unclear"
          : "Need a wider view",
  ]
    .filter(Boolean)
    .join(" · ");
  if ($("coverage").textContent !== label) $("coverage").textContent = label;
  if ($("formation").textContent !== detail)
    $("formation").textContent = detail;
  strip.style.setProperty("--count", n);
}
function inspectTrack() {
  showLineup();
  const a = selected,
    p = positionAt(a),
    pts = a.points;
  const scale = width / Math.max(raw.width, 1);
  function lastSeen(entry) {
    const last = entry.points.findLast(
      (p) => p.t <= stamp && !p.archived && !p.predicted,
    );
    return last ? "Last seen " + last.t.toFixed(1) + "s" : "Lost";
  }
  const status = (a, q) =>
    q?.predicted
      ? "Estimated"
      : q?.detected
        ? "Detected"
        : q?.manual
          ? "Marked"
          : q?.recovered
            ? "Reacquired"
            : q
              ? "Matched"
              : a.lost || a.model?.dormant
                ? lastSeen(a)
                : a.points.length
                  ? stamp < a.points[0].t
                    ? "At " + a.points[0].t.toFixed(1) + "s"
                    : "Off track"
                  : "Tap helmet";
  for (const entry of players) {
    const text = [
      entry.team,
      entry.position,
      entry.jersey ? entry.jersey + " ?" : "",
      status(entry, positionAt(entry)),
    ]
      .filter(Boolean)
      .join(" · ");
    if (entry.status.textContent !== text) entry.status.textContent = text;
  }
  $("focusName").textContent = a.name;
  $("state").textContent = status(a, p);
  $("state").style.color = p?.predicted ? "#ffad69" : "";
  const lens = $("lens").getContext("2d");
  lens.clearRect(0, 0, 240, 166);
  if (ready && p) {
    lens.drawImage(raw, p.x - 48, p.y - 22, 96, 66, 0, 0, 240, 166);
    lens.beginPath();
    lens.arc(120, 55, 18, 0, Math.PI * 2);
    lens.setLineDash(p.predicted ? [5, 4] : []);
    lens.lineWidth = 2;
    lens.strokeStyle = p.predicted ? "#ffad69" : a.color;
    lens.stroke();
  }
  const hist = $("history"),
    g = hist.getContext("2d"),
    duration = stream || endedFeed ? Math.max(stamp, 1) : v.duration;
  g.clearRect(0, 0, hist.width, hist.height);
  const seekable = ready && !stream;
  hist.classList.toggle("seek", seekable);
  let estimates = 0;
  if (duration > 0) {
    const sx = hist.width / duration;
    for (let i = 0; i < pts.length; i++) {
      const q = pts[i],
        next = pts[i + 1];
      if (q.predicted) estimates++;
      g.fillStyle = q.predicted ? "#ffad69" : a.color;
      const span =
        next && !next.manual && !next.segmentStart ? next.t - q.t : 0.01;
      g.fillRect(q.t * sx, 0, Math.max(3, span * sx + 1), hist.height);
    }
    g.fillStyle = "#08171a";
    g.fillRect(stamp * sx - 5, 0, 10, hist.height);
    g.fillStyle = "#fff";
    g.fillRect(stamp * sx - 2, 0, 4, hist.height);
  }
  $("gap").disabled = !seekable || !estimates;
  $("gap").hidden = !!stream || endedFeed;
  $("readouts").textContent =
    (p
      ? Math.round(p.x * scale) +
        ", " +
        Math.round((p.y * height) / raw.height) +
        " px · "
      : "") +
    pts.length +
    (pts.length === 1 ? " pt · " : " pts · ") +
    estimates +
    " estimated";
}
