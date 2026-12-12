"use strict";
const $ = (id) => document.getElementById(id),
  v = $("movie"),
  view = $("view"),
  ctx = view.getContext("2d");
const raw = document.createElement("canvas"),
  source = raw.getContext("2d", { willReadFrequently: true });
let points = [],
  isSample = true,
  url = null,
  busy = false,
  token = 0,
  ready = false;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
const note = (s) => ($("status").textContent = s);
function stop() {
  token++;
  v.pause();
  busy = false;
  $("track").textContent = "Track 2 seconds";
  $("play").textContent = "Play film";
}
function reset() {
  if (!ready) return;
  points = [];
  note("Tap a helmet on the paused frame to choose a player.");
  draw();
}
async function openFilm(file) {
  stop();
  ready = false;
  points = [];
  if (url) URL.revokeObjectURL(url);
  url = null;
  isSample = !file;
  const session = token;
  $("track").disabled = $("go").disabled = $("download").disabled = true;
  $("name").textContent = file
    ? file.name
    : "SMU vs Louisville • 2025 • Sample film";
  note("Loading video…");
  try {
    const clip =
      file ||
      (await fetch("sample.webm").then((r) => {
        if (!r.ok) throw Error("sample missing");
        return r.blob();
      }));
    if (token !== session) return;
    url = URL.createObjectURL(clip);
    v.src = url;
    v.load();
  } catch {
    note("Sample unavailable. Open a local video to continue.");
  }
}
v.onerror = () => {
  ready = false;
  note("Couldn’t decode this film. Try an MP4 or WebM your browser supports.");
};
v.onloadedmetadata = () => {
  if (!Number.isFinite(v.duration) || !v.videoWidth || v.duration <= 0) {
    note("Choose a video file with a known duration.");
    return;
  }
  const scale = Math.min(1, 1152 / v.videoWidth, 850 / v.videoHeight);
  raw.width = view.width = Math.round(v.videoWidth * scale);
  raw.height = view.height = Math.round(v.videoHeight * scale);
  $("time").max = Math.max(0, v.duration - 0.002);
};
v.onloadeddata = async () => {
  if (ready || !Number.isFinite(v.duration)) return;
  ready = true;
  const session = token;
  if (isSample) {
    await seek(1);
    if (token !== session) return;
    mark(682, 215);
    note(
      "The near receiver’s helmet is marked. Run the tracker, or tap a different helmet.",
    );
  } else {
    reset();
  }
  draw();
};
function seek(t) {
  t = clamp(t, 0, Number($("time").max));
  if (Math.abs(t - v.currentTime) < 0.0002 && !v.seeking)
    return Promise.resolve();
  return new Promise((resolve, reject) => {
    const done = () => {
      clearTimeout(timer);
      v.removeEventListener("seeked", done);
      resolve();
    };
    const timer = setTimeout(() => {
      v.removeEventListener("seeked", done);
      reject(Error("Video seek timed out"));
    }, 7000);
    v.addEventListener("seeked", done);
    v.currentTime = t;
  });
}
function photo() {
  source.drawImage(v, 0, 0, raw.width, raw.height);
  return source.getImageData(0, 0, raw.width, raw.height).data;
}
function current() {
  return points.findLast((p) => p.t <= v.currentTime + 0.015);
}
function draw() {
  if (!ready || v.readyState < 2) return;
  ctx.drawImage(v, 0, 0, view.width, view.height);
  const last = current();
  if (last && Math.abs(v.currentTime - last.t) < 0.065) {
    ctx.beginPath();
    for (const p of points) {
      if (p.t > last.t) break;
      ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = "#08171a";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = "#daff59";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(last.x, last.y, 16, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#08171a";
    ctx.stroke();
    ctx.strokeStyle = last.error > 35 ? "#ff936e" : "#daff59";
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  $("time").value = v.currentTime;
  $("clock").textContent = v.currentTime.toFixed(2) + " s";
  $("track").disabled =
    !busy &&
    (!last ||
      Math.abs(v.currentTime - last.t) > 0.065 ||
      v.currentTime >= v.duration - 0.034);
  $("go").disabled = $("download").disabled = points.length < 2 || busy;
}
function mark(x, y) {
  points = points.filter((p) => p.t < v.currentTime - 0.016);
  points.push({
    x: clamp(Math.round(x), 0, raw.width - 1),
    y: clamp(Math.round(y), 0, raw.height - 1),
    t: v.currentTime,
    error: 0,
    manual: true,
  });
  note("Helmet marked. Track forward or use arrow keys to adjust.");
  draw();
}
function patch(img, x, y) {
  const a = [];
  for (let j = -8; j <= 8; j += 2)
    for (let i = -8; i <= 8; i += 2) {
      const n =
        (clamp(y + j, 0, raw.height - 1) * raw.width +
          clamp(x + i, 0, raw.width - 1)) *
        4;
      a.push(img[n], img[n + 1], img[n + 2]);
    }
  return a;
}
// No positions beyond the first click are supplied. Match pixels around the previous detection.
function locate(img, ref, seed, x, y, vx, vy) {
  const radius = 12,
    px = Math.round(x + vx),
    py = Math.round(y + vy);
  let best = { x, y, error: Infinity };
  for (let b = py - radius; b <= py + radius; b++)
    for (let a = px - radius; a <= px + radius; a++) {
      if (a < 8 || b < 8 || a >= raw.width - 8 || b >= raw.height - 8) continue;
      let cost = 0,
        k = 0;
      for (let j = -8; j <= 8; j += 2)
        for (let i = -8; i <= 8; i += 2) {
          let n = ((b + j) * raw.width + a + i) * 4;
          for (let c = 0; c < 3; c++, k++)
            cost +=
              Math.abs(img[n + c] - ref[k]) * 0.82 +
              Math.abs(img[n + c] - seed[k]) * 0.18;
        }
      const error = cost / k + 0.18 * ((a - px) ** 2 + (b - py) ** 2);
      if (error < best.error) best = { x: a, y: b, error };
    }
  return best;
}
async function track() {
  if (busy) {
    stop();
    draw();
    note("Stopped. Review the last position before continuing.");
    return;
  }
  const start = current();
  if (!start || Math.abs(v.currentTime - start.t) > 0.065) return;
  stop();
  const session = token;
  busy = true;
  $("track").textContent = "Stop";
  points = points.slice(0, points.indexOf(start) + 1);
  let { x, y } = start,
    vx = 0,
    vy = 0;
  try {
    await seek(start.t);
    if (token !== session) return;
    const seed = patch(photo(), x, y);
    let ref = seed.slice();
    for (let i = 1; i <= 60; i++) {
      const t = start.t + i / 30;
      if (t >= v.duration - 0.002) break;
      await seek(t);
      if (token !== session) return;
      if (Math.abs(v.currentTime - t) > 0.02) throw Error("Unable to scrub");
      const img = photo(),
        m = locate(img, ref, seed, x, y, vx, vy);
      if (!Number.isFinite(m.error) || m.error > 60) {
        note("Lost the patch. Tap the helmet here to correct and continue.");
        return;
      }
      vx = 0.6 * vx + 0.4 * (m.x - x);
      vy = 0.6 * vy + 0.4 * (m.y - y);
      x = m.x;
      y = m.y;
      const p = patch(img, x, y);
      ref = ref.map((s, k) => 0.65 * s + 0.35 * p[k]);
      points.push({ ...m, t: v.currentTime, manual: false });
      if (i % 5 === 0) note("Reading the video • " + i + " of 60 samples");
      draw();
    }
    note(
      points.length +
        " positions • " +
        (points.at(-1).t - points[0].t).toFixed(2) +
        " seconds. Review the ring against the film." +
        (points.some((p) => p.error > 35) ? " Orange marks a weak match." : ""),
    );
  } catch (e) {
    if (token === session)
      note(
        "Tracking interrupted. Try another position or a browser-compatible MP4.",
      );
  } finally {
    if (token === session) {
      stop();
      draw();
    }
  }
}
function playback() {
  if (!ready) return;
  if (!v.paused || busy) {
    stop();
    draw();
    return;
  }
  const session = ++token;
  v.playbackRate = 0.5;
  $("play").textContent = "Pause";
  v.play().catch(() => {
    stop();
    note("Playback unavailable. Try a supported MP4 file.");
  });
  function cycle() {
    if (session !== token) return;
    draw();
    if (!v.paused && !v.ended) requestAnimationFrame(cycle);
    else stop();
  }
  requestAnimationFrame(cycle);
}
async function move(t) {
  stop();
  const session = token;
  try {
    await seek(t);
    if (session === token) draw();
  } catch {
    if (session === token) note("Could not seek to this frame.");
  }
}
view.onclick = (e) => {
  if (!ready || v.seeking) return;
  stop();
  const r = view.getBoundingClientRect();
  mark(
    ((e.clientX - r.left) * view.width) / r.width,
    ((e.clientY - r.top) * view.height) / r.height,
  );
};
view.onkeydown = (e) => {
  const p = current();
  if (p && e.key.startsWith("Arrow")) {
    e.preventDefault();
    stop();
    mark(
      p.x + (e.key === "ArrowRight") - (e.key === "ArrowLeft"),
      p.y + (e.key === "ArrowDown") - (e.key === "ArrowUp"),
    );
  }
};
$("time").oninput = (e) => {
  if (ready) move(+e.target.value);
};
$("back").onclick = () => ready && move(v.currentTime - 1 / 30);
$("forward").onclick = () => ready && move(v.currentTime + 1 / 30);
$("clear").onclick = () => {
  stop();
  reset();
};
$("sample").onclick = () => openFilm(null);
$("file").onchange = (e) => {
  const f = e.target.files[0];
  if (f) openFilm(f);
  e.target.value = "";
};
$("play").onclick = playback;
$("track").onclick = track;
$("go").onclick = async () => {
  stop();
  const n = token;
  await seek(points[0].t);
  if (token === n) {
    draw();
    playback();
  }
};
$("download").onclick = () => {
  const rows = [
    "seconds,x_px,y_px,match_error,source",
    ...points.map((p) =>
      [
        p.t.toFixed(4),
        ((p.x * v.videoWidth) / raw.width).toFixed(1),
        ((p.y * v.videoHeight) / raw.height).toFixed(1),
        p.error.toFixed(2),
        p.manual ? "manual" : "tracked",
      ].join(","),
    ),
  ];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([rows.join("\n")], { type: "text/csv" }),
  );
  a.download = "player-track.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
};
openFilm(null);
