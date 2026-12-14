"use strict";
const $ = (id) => document.getElementById(id),
  v = $("movie"),
  view = $("view"),
  ctx = view.getContext("2d");
const raw = document.createElement("canvas"),
  source = raw.getContext("2d", { willReadFrequently: true });
const note = (s) => ($("status").textContent = s);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
let stamp = 0,
  mode = "idle",
  limit = Infinity;
let ready = false,
  stream = null,
  endedFeed = false,
  url = null,
  session = 0,
  request = 0,
  cycle = 0;
let origin = null,
  width = 0,
  height = 0;
const pixels = () => source.getImageData(0, 0, raw.width, raw.height).data;
const sample = () => {
  $("reel").scrollIntoView({ block: "center" });
  (
    $("reel").querySelector('[aria-pressed="true"]') ||
    $("reel").firstElementChild
  ).focus({ preventScroll: true });
};
function current() {
  return positionAt(selected);
}
function canTrack(a) {
  const p = positionAt(a);
  return (
    p &&
    !p.preview &&
    (!p.predicted || a.model?.lastSeen === p.t) &&
    (!a.lost || p.t >= stamp - 0.001)
  );
}
function count() {
  return players.reduce((sum, a) => sum + a.points.length, 0);
}
function atFinish() {
  return v.ended || stamp >= v.duration - 0.003;
}
function preRoll() {
  return (
    ready &&
    !$("story").hidden &&
    stamp < 1.499 &&
    !players.some((a) => a.chosen && a.points[0]?.t <= stamp + 0.001) &&
    players.some((a) => a.points[0]?.t === 1.5)
  );
}
function controls() {
  const total = count(),
    has = preRoll() || players.some(canTrack),
    paths = players.some((a) => a.points.length > 1);
  const live = !!stream || endedFeed,
    playing = mode !== "idle",
    tracking = mode === "track",
    active = ready && !endedFeed;
  const atEnd = !live && atFinish();
  for (const id of ["back", "time", "forward", "play", "rate", "short", "go"])
    $(id).hidden = live;
  $("camera").hidden = !navigator.mediaDevices?.getUserMedia || !!stream;
  $("screen").hidden = !navigator.mediaDevices?.getDisplayMedia || !!stream;
  $("end").hidden = !stream;
  $("track").hidden = endedFeed || (live && !tracking);
  $("track").textContent = tracking
    ? live
      ? "Stop tracking"
      : "Pause tracking"
    : atEnd && total
      ? "Track again"
      : "Track live";
  $("track").disabled =
    !active || (!tracking && (live || (!has && !(atEnd && total))));
  $("short").disabled = !active || !has || playing || atEnd;
  $("track").classList.toggle("playing", tracking);
  $("play").classList.toggle("playing", playing);
  $("count").textContent =
    total && !paths
      ? total + (total === 1 ? " mark" : " marks")
      : tracking
        ? "Tracking · " + players.filter((a) => a.model).length + " active"
        : mode === "review"
          ? "Review"
          : stream
            ? "Live"
            : total
              ? total + " points"
              : "";
  $("add").disabled = !active || players.length >= Vision.capacity;
  $("edit").disabled = !active;
  $("play").title = playing ? "Pause" : atEnd ? "Replay film" : "Play film";
  $("play").setAttribute("aria-label", $("play").title);
  for (const id of ["back", "forward", "time", "play", "rate"])
    $(id).disabled = !active;
  $("go").disabled = !active || !paths;
  $("download").disabled = !paths;
  $("clear").hidden = endedFeed;
  $("clear").disabled = !selected.points.length;
  $("name").classList.toggle("onair", !!stream);
  studioControls();
  Pick.status();
}
const fieldEdges = new FieldEdges();
$("filmEdges").onchange = () => {
  if (ready) draw();
};
function draw() {
  crop = reframe();
  ctx.save();
  ctx.scale(crop.z, crop.z);
  ctx.translate(-crop.x, -crop.y);
  ctx.drawImage(raw, 0, 0);
  const edges =
    $("filmEdges").checked && raw.width && raw.height
      ? fieldEdges.draw(ctx, raw, stamp, 0, 0, raw.width, raw.height)
      : [];
  const edgeLabel = !$("filmEdges").checked ? "" : FieldEdges.label(edges);
  if ($("filmEdgeState").textContent !== edgeLabel)
    $("filmEdgeState").textContent = edgeLabel;
  FilmRead.field();
  highlight();
  drawInk();
  ctx.restore();
  GameRoom.syncPlot();
  FilmRead.sync();
  inspectTrack();
  frameInfo();
  if (!stream && !endedFeed) $("time").value = stamp;
  $("clock").textContent = (stream ? "LIVE • " : "") + stamp.toFixed(2) + " s";
  controls();
}
function capture(t) {
  stamp = t;
  source.drawImage(v, 0, 0, raw.width, raw.height);
}
function mark(x, y) {
  AutoFilm.cancelStart();
  AutoFilm.resume();
  if (selected.auto?.height) selected.scaleHint = selected.auto.height;
  if (overheadView && selected.auto) {
    selected.overheadSide = selected.auto.upper;
    selected.overheadInk = selected.auto.strongInk;
  }
  selected.auto = null;
  selected.restart = false;
  Pick.marked(selected);
  const img = pixels();
  markHelmet(selected, x, y, img);
  cameraStart(img);
  if (stream || mode !== "idle") {
    if (mode !== "track") {
      for (const a of players) if (a !== selected) a.model = null;
      limit = Infinity;
    }
    mode = "track";
    note("Tracking " + selected.name + ". Tap again to correct.");
  } else note(selected.name + " marked. Track live to continue.");
  refresh();
}
function pause(message) {
  mode = "idle";
  if (!stream) {
    cycle++;
    v.pause();
  }
  if (message) note(message);
  controls();
}
function release() {
  fieldEdges.reset();
  AutoFilm.stop();
  cycle++;
  session++;
  request++;
  if (stream) for (const t of stream.getTracks()) t.stop();
  stream = null;
  ready = false;
  mode = "idle";
  v.onloadeddata = v.onerror = v.onended = null;
  v.pause();
  v.srcObject = null;
  v.removeAttribute("src");
  v.load();
  if (url) URL.revokeObjectURL(url);
  url = null;
}
function endFeed(message) {
  if (!stream) return;
  GameRoom.finish("Feed ended");
  release();
  Pick.reset();
  resetStudio();
  FilmRead.hide();
  endedFeed = true;
  source.clearRect(0, 0, raw.width, raw.height);
  ctx.clearRect(0, 0, view.width, view.height);
  $("clock").textContent = stamp.toFixed(2) + " s";
  inspectTrack();
  $("name").title = $("name").textContent = "Live feed ended";
  note(
    message || "Feed ended. Save your points before opening another source.",
  );
  controls();
}
let overheadView = false;
let challengeFile = null;
const challengeDialog = $("filmChallenge");
const challengeFrame = challengeDialog.querySelector("iframe");
$("openChallenge").onclick = () => {
  if (!challengeFile || !ready || stream) return;
  pause();
  challengeFrame.src = "duel.html?tracker";
  challengeDialog.showModal();
};
window.addEventListener("message", (event) => {
  if (
    event.origin !== location.origin ||
    !challengeDialog.open ||
    event.source !== challengeFrame.contentWindow ||
    event.data !== "duel-ready" ||
    !challengeFile
  )
    return;
  event.source.postMessage(
    { type: "duel-film", file: challengeFile, at: v.currentTime },
    location.origin,
  );
});
challengeDialog.addEventListener("close", () =>
  challengeFrame.removeAttribute("src"),
);
function resetSource(name, libraryClip, unmarked) {
  challengeFile = null;
  $("playUpload").hidden = true;
  GameRoom.open(null, false);
  delete $("skyFile").dataset.forced;
  $("csvLabel").textContent = "Save CSV";
  overheadView = !!libraryClip?.overhead;
  release();
  Pick.reset();
  resetStudio();
  FilmRead.hide();
  FilmLibrary.select(libraryClip, unmarked);
  endedFeed = false;
  origin = null;
  stamp = 0;
  $("name").title = $("name").textContent = name;
  $("clock").textContent = "0.00 s";
  view.width = 1152;
  view.height = 450;
  startPlayers();
  note("Preparing video…");
  controls();
}
function setup() {
  width = v.videoWidth;
  height = v.videoHeight;
  if (width < 24 || height < 24) return false;
  const scale = Math.min(1, 1152 / width, 850 / height);
  raw.width = view.width = Math.round(width * scale);
  raw.height = view.height = Math.round(height * scale);
  return Math.min(raw.width, raw.height) >= 22;
}
function seek(t) {
  t = clamp(t, 0, +$("time").max);
  if (!v.seeking && Math.abs(v.currentTime - t) < 0.0001)
    return Promise.resolve();
  return new Promise((resolve, reject) => {
    function finish() {
      v.removeEventListener("seeked", finish);
      clearTimeout(timer);
      resolve();
    }
    const timer = setTimeout(() => {
      v.removeEventListener("seeked", finish);
      reject(Error("seek timeout"));
    }, 7000);
    v.addEventListener("seeked", finish);
    v.currentTime = t;
  });
}
function trackFrame(img, t, camera, roster) {
  const peers = [];
  const active = roster
    .filter((a) => a.model)
    .sort((a, b) =>
      overheadView
        ? 0
        : Number(!!a.model.identity?.dark) - Number(!!b.model.identity?.dark) ||
          Number(b === selected) - Number(a === selected) ||
          (a.model.gap || 0) - (b.model.gap || 0),
    );
  const batch = overheadView
    ? Overhead.follow(
        active.map((a) => a.model),
        img,
        t,
      )
    : null;
  for (const a of active) {
    if (!batch && t <= a.model.time + 0.001) continue;
    const p = batch ? batch.get(a.model) : a.model.step(img, t, peers, camera);
    if (p?.lost) {
      a.model = null;
      a.lost = true;
    } else if (p) {
      p.pan = camera;
      record(a, p);
      if (!p.predicted) peers.push(a.model);
    }
  }
}
// Extend only paths ending at this frame. Seeking through a saved run
// must never overwrite points or attach a future mark to an older frame.
async function move(t, step = false) {
  if (!ready || stream) return false;
  Pick.clear();
  pause();
  const n = cycle;
  const extend = step
    ? players.filter(
        (a) => canTrack(a) && Math.abs(a.points.at(-1).t - stamp) < 0.002,
      )
    : [];
  if (extend.length) {
    const img = pixels();
    for (const a of extend) {
      const p = a.points.at(-1);
      if (!a.model || a.model.lastSeen !== p.t) anchor(a, p, img);
    }
    cameraStart(img);
  }
  if (!step) GameRoom.reset();
  const before = stamp;
  try {
    await seek(t);
    if (n !== cycle) return false;
    capture(v.currentTime);
    if (extend.length && stamp > before + 0.001 && stamp - before < 0.21) {
      const img = pixels();
      if (!cameraCut(img, stamp))
        trackFrame(img, stamp, cameraFrame(img, stamp), extend);
      else
        for (const a of extend) {
          a.model = null;
          a.lost = true;
        }
    }
    if ($("scout").open) FilmRead.refreshQuick();
    draw();
    note(
      current()?.predicted
        ? "Estimated position. Tap the visible helmet to correct it, or use Review to see the recovery."
        : current()
          ? "Resume tracking or tap the player to correct the marker."
          : preRoll()
            ? "Press play. Player tracking starts at 1.50 s."
            : "Tap the player to start a new track here.",
    );
    return true;
  } catch {
    if (n === cycle) note("Could not seek to this frame.");
    return false;
  }
}
async function openFilm(
  file,
  unmarked = false,
  item = file ? null : FilmLibrary.guided,
  drone = false,
) {
  const guided = item?.key === "smu" && !unmarked;
  resetSource(file ? file.name : item.name, item, unmarked);
  if (drone) {
    overheadView = true;
    $("skyFile").dataset.forced = "1";
  }
  const id = session;
  try {
    const clip =
      file ||
      (await fetch(item.video).then((r) => {
        if (!r.ok) throw Error();
        return r.blob();
      }));
    if (id !== session) return;
    challengeFile = file || null;
    $("playUpload").hidden = !file;
    url = URL.createObjectURL(clip);
    v.onerror = () => {
      if (id === session) {
        ready = false;
        pause("Couldn’t decode this video. Try a compatible MP4 or WebM.");
      }
    };
    v.onloadeddata = async () => {
      if (id !== session || ready) return;
      if (!Number.isFinite(v.duration) || v.duration <= 0 || !setup()) {
        note("Choose a playable video with a known duration.");
        return;
      }
      $("time").max = Math.max(0, v.duration - 0.002);
      if (guided) {
        try {
          await seek(1.5);
          if (id !== session) return;
          capture(1.5);
          startPlayers(true);
          await seek(0);
        } catch {
          if (id === session)
            note("Could not load the example. Try a local clip.");
          return;
        }
      }
      if (id !== session) return;
      await FilmRead.open(guided ? null : clip);
      if (id !== session) return;
      ready = true;
      capture(v.currentTime);
      if (item?.focus && !unmarked) {
        Object.assign(players[0], item.focus);
        startMark();
        AutoFilm.open(true);
        draw();
        note(
          "Play to follow the runner from a hand-marked start, or select Try Auto to scan the frame.",
        );
      } else if (!guided) {
        note(
          FilmLibrary.paused
            ? "Press play to track. Tap a helmet to adjust a marker."
            : "Analyzing the opening frame. Playback will start automatically.",
        );
        AutoFilm.open(false, unmarked);
        draw();
      } else {
        draw();
        AutoFilm.open(true);
        note("Press play to test the read. Player tracking starts at 1.50 s.");
      }
    };
    v.onended = () => {
      if (id === session && mode === "repeat") {
        run("repeat");
        return;
      }
      if (id === session && mode !== "repeat" && mode !== "review")
        GameRoom.finish("End of film");
      if (id === session && mode !== "idle")
        pause(
          GameRoom.enabled
            ? "Film ended. The game log is ready to review."
            : players.some((a) => a.lost)
              ? "Film ended. Check the players marked Lost and re-mark them where they dropped out."
              : "Film ended. Review the tracks or play again.",
        );
    };
    v.src = url;
    v.load();
  } catch {
    if (id === session)
      note("Example unavailable. Open a local video to continue.");
  }
}
async function connect(camera) {
  const id = ++request;
  let feed;
  try {
    feed = camera
      ? await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        })
      : await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });
  } catch {
    if (id === request)
      note(
        "No video shared. Allow video access to connect or open a saved clip.",
      );
    return;
  }
  if (id !== request) {
    feed.getTracks().forEach((t) => t.stop());
    return;
  }
  resetSource(camera ? "Live • Camera" : "Live • Shared video");
  stream = feed;
  const timeout = setTimeout(() => {
    if (stream === feed && !ready)
      endFeed("No frames received. Try another video source.");
  }, 12000);
  controls();
  const track = feed.getVideoTracks()[0];
  const done = () => {
    if (stream === feed) endFeed();
  };
  if (!track || track.readyState === "ended") {
    done();
    return;
  }
  track.addEventListener("ended", done, { once: true });
  v.onerror = () => {
    if (stream === feed) endFeed("Feed unavailable. Try another source.");
  };
  v.onloadeddata = () => {
    if (stream !== feed || ready) return;
    clearTimeout(timeout);
    if (!setup()) {
      endFeed("No usable picture. Try a larger video source.");
      return;
    }
    FilmRead.open(null, true);
    ready = true;
    capture(0);
    draw();
    note("Live preview. Looking for players…");
    loop(++cycle);
    AutoFilm.open(false);
  };
  v.srcObject = feed;
  v.playbackRate = 1;
  try {
    await v.play();
  } catch {
    if (stream === feed) endFeed("Live playback blocked. Try again.");
  }
}
// Match only newly presented frames. Stream media times can start far from zero.
function loop(n) {
  if (n !== cycle || !ready) return;
  async function next(_, meta) {
    if (n !== cycle || !ready) return;
    if (v.readyState < 2 || v.seeking) {
      loop(n);
      return;
    }
    const time = meta?.mediaTime ?? v.currentTime;
    if (stream && origin === null) origin = time;
    let t = stream ? time - origin : time;
    if (width !== v.videoWidth || height !== v.videoHeight) {
      if (!stream) {
        pause("Frame size changed. Open a fixed-size clip.");
        return;
      }
      // A shared tab may resize on entering full screen. Preserve old
      // source coordinates without stretching trails onto the new image.
      if (v.videoWidth >= 24 && v.videoHeight >= 24) {
        for (const a of players) {
          a.model = null;
          a.lost = !!a.points.length;
          for (let i = a.points.length - 1; i >= 0; i--) {
            const p = a.points[i];
            if (p.archived) break;
            p.archived = true;
            p.sourceX = (p.x * width) / raw.width;
            p.sourceY = (p.y * height) / raw.height;
          }
        }
        mode = "idle";
        meter = pan = null;
        if (!setup()) {
          endFeed("The new video is too small to track.");
          return;
        }
        capture(Math.max(t, stamp + 0.002));
        AutoFilm.resize();
        draw();
        note(
          "Live picture resized. Previous points saved. Tap to restart a custom track.",
        );
      }
      loop(n);
      return;
    }
    if (t > stamp + 0.001) {
      // Preserve the hand-marked frame as the exact tracking reference.
      if (mode === "track" && preRoll() && t >= 1.5) {
        v.pause();
        try {
          await seek(1.5);
          if (n !== cycle) return;
          capture(1.5);
          draw();
          await run("track", limit - 1.5);
        } catch {
          if (n === cycle) pause("Could not reach the first tracking frame.");
        }
        return;
      }
      // When a busy device drops a large chunk of recording, recover a
      // nearby frame instead of guessing a jump across the missing time.
      if (
        !stream &&
        mode === "track" &&
        !preRoll() &&
        t - stamp > 0.21 &&
        v.duration - stamp > 0.22
      ) {
        v.pause();
        try {
          await seek(stamp + 0.1);
          if (n !== cycle) return;
          t = v.currentTime;
          await v.play();
          if (n !== cycle) return;
        } catch {
          if (n === cycle) pause("Playback interrupted. Press Play to resume.");
          return;
        }
      }
      capture(t);
      const trackingImage = mode === "track" ? pixels() : null;
      if (trackingImage && cameraCut(trackingImage, t)) {
        GameRoom.finish("Camera cut");
        for (const a of players) {
          a.lost = !!a.points.length;
          a.model = null;
          if (a.auto && !a.chosen && !a.edited) a.restart = true;
        }
        meter = pan = null;
        mode = stream ? "idle" : "play";
        AutoFilm.newShot();
        if (!stream && !AutoFilm.currentAuto()) pause();
        note(
          AutoFilm.currentAuto()
            ? "Camera changed. Scanning the next shot…"
            : "Camera changed. Tap a helmet to restart your player in this shot.",
        );
        draw();
        loop(n);
        return;
      }
      // Test overhead lineups only after matching this frame. At 10 fps the
      // prior points are already older than positionAt's validity window.
      const afterTrack = overheadView && mode === "track" && !preRoll();
      if (!afterTrack) AutoFilm.watch(trackingImage);
      if (mode === "track" && preRoll()) {
        draw();
        loop(n);
        return;
      }
      if (mode === "track") {
        const img = trackingImage || pixels();
        // Process the unobscured bright helmets before looking for dark helmets
        // that might be behind them. All players read the same raw video frame.
        const camera = cameraFrame(img, t);
        // Keep the original guided starters even when a manually added
        // player starts tracking before their reference frame.
        if (!$("story").hidden && t >= 1.5 && t < 1.72) {
          for (const a of players) {
            if (
              !a.model &&
              !a.lost &&
              a.points.length === 1 &&
              a.points[0].t === 1.5
            ) {
              anchor(a, a.points[0], img);
            }
          }
        }
        trackFrame(img, t, camera, players);
        if (afterTrack) AutoFilm.watch(img);
        if (!players.some((a) => a.model)) {
          if (AutoFilm.currentAuto()) {
            mode = stream ? "idle" : "play";
            note("Looking for players again. Tap a helmet to mark one.");
          } else pause("Lost the match. Tap a helmet to mark it again.");
        } else if (t >= limit - 0.001)
          pause("Segment complete. Check the marks before continuing.");
      } else if (mode === "repeat" && t >= loopBounds.end - 0.001) {
        run("repeat");
        return;
      } else if (mode === "review" && t >= limit - 0.001)
        pause("Review finished.");
      GameRoom.tick();
      draw();
    }
    loop(n);
  }
  if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(next);
  else requestAnimationFrame(next);
}
function startMark() {
  const [x, y] = FilmLibrary.current.mark;
  markHelmet(players[0], x, y, pixels());
  choose(players[0]);
  note("Starting from a hand-marked helmet. Tap to correct it.");
}
async function run(action, seconds = Infinity) {
  if (!ready || stream || v.seeking) return;
  if (inking) setDrawing(false);
  const manual = Pick.armed;
  if (action === "play" && manual && !atFinish()) action = "track";
  Pick.clear();
  if (
    action === "play" &&
    stamp < 0.05 &&
    FilmLibrary.current?.mark &&
    !count() &&
    players.length === 1 &&
    !players[0].edited
  ) {
    startMark();
    action = "track";
  }
  if (action === "repeat") {
    if (!loopBounds || !(await move(loopBounds.start))) return;
  } else if (action === "review" || (atFinish() && action === "track")) {
    const starts = players
      .filter((a) => a.points.length)
      .map((a) => a.points[0].t);
    if (!starts.length || !(await move(Math.min(...starts)))) return;
  } else if (atFinish() && !(await move(0))) return;
  if (
    action === "play" &&
    players.some(canTrack) &&
    !players.some((a) => a.points.at(-1)?.t > stamp + 0.01)
  )
    action = "track";
  if (
    action === "play" &&
    preRoll() &&
    !players.some((a) => a.points.length > 1)
  )
    action = "track";
  if (action === "track" && preRoll()) {
    limit = stamp + seconds;
  } else if (action === "track") {
    if (!players.some(canTrack)) return;
    const img = pixels();
    for (const a of players) {
      if (
        !canTrack(a) ||
        (manual && a !== manual && a.points.at(-1)?.t > stamp + 0.01)
      ) {
        a.model = null;
        continue;
      }
      const p = positionAt(a);
      a.points.length = a.points.lastIndexOf(p) + 1;
      if (
        !a.model ||
        a.model.lastSeen !== p.t ||
        (!p.predicted && (a.model.x !== p.x || a.model.y !== p.y))
      )
        anchor(a, p, img);
    }
    cameraStart(img);
    limit = stamp + seconds;
  } else if (action === "review")
    limit = Math.max(...players.map((a) => a.points.at(-1)?.t ?? 0));
  mode = action;
  const n = ++cycle;
  v.playbackRate = +$("rate").value;
  note(
    action === "repeat"
      ? "Looping the matchup. Select Loop again to stop."
      : action === "track"
        ? "Tracking live. Dashed orange marks are estimates. Select a player and choose Move to correct."
        : action === "review"
          ? "Reviewing saved positions. Choose Move to correct a track."
          : "Playing film. Tap a helmet to track it.",
  );
  controls();
  loop(n);
  try {
    await v.play();
  } catch {
    if (n === cycle)
      pause("Playback blocked. Try again or open a supported clip.");
  }
}
view.onclick = Pick.tap;
view.addEventListener("pointermove", Pick.hover);
view.onkeydown = (e) => {
  const p = current();
  if (ready && !inking && p && e.key.startsWith("Arrow")) {
    e.preventDefault();
    Pick.save(selected);
    mark(
      p.x + (e.key === "ArrowRight") - (e.key === "ArrowLeft"),
      p.y + (e.key === "ArrowDown") - (e.key === "ArrowUp"),
    );
  }
};
$("sample").onclick = sample;
$("camera").onclick = () => connect(true);
$("screen").onclick = () => connect(false);
$("end").onclick = () => endFeed();
$("file").onchange = (e) => {
  const f = e.target.files[0];
  if (f) openFilm(f);
  e.target.value = "";
};
$("skyFile").onchange = (e) => {
  const f = e.target.files[0];
  if (f) openFilm(f, false, null, true);
  e.target.value = "";
};
$("time").oninput = (e) => move(+e.target.value);
$("rate").onchange = () => {
  if (!stream) v.playbackRate = +$("rate").value;
};
$("back").onclick = () => move(stamp - 1 / 30);
$("forward").onclick = () => move(stamp + 1 / 30, true);
$("clear").onclick = () => {
  if (!stream) pause();
  Pick.clear();
  selected.auto = null;
  selected.edited = true;
  selected.points = [];
  selected.model = null;
  selected.lost = false;
  if (!players.some((a) => a.model)) pause();
  note("Cleared " + selected.name + ". Tap a helmet to re-mark this player.");
  draw();
};
$("play").onclick = () =>
  mode !== "idle"
    ? pause("Paused. Tap a marker to select it or a free helmet to track.")
    : run("play");
$("track").onclick = () => {
  if (mode !== "track") return run("track");
  if (stream) AutoFilm.suspend();
  pause(
    stream
      ? "Preview only. Tap a player or rescan to start tracking."
      : "Paused. Choose Track live to continue.",
  );
};
$("short").onclick = () => run("track", 2);
$("go").onclick = () => run("review");
$("download").onclick = () => {
  const safe = (s) =>
    '"' + (/^[=+@-]/.test(s) ? "'" : "") + s.replaceAll('"', '""') + '"';
  const rows = [
    "seconds,x_px,y_px,match_error,source,player,number,position,team",
  ];
  for (const entry of players) {
    for (const p of entry.points) {
      rows.push(
        [
          p.t.toFixed(4),
          (p.sourceX ?? (p.x * width) / raw.width).toFixed(1),
          (p.sourceY ?? (p.y * height) / raw.height).toFixed(1),
          p.error?.toFixed(2) ?? "",
          p.libraryMark
            ? "manual"
            : p.segmentStart
              ? "new detection"
              : p.detected
                ? "detected"
                : p.manual
                  ? "manual"
                  : p.interpolated
                    ? "interpolated"
                    : p.predicted
                      ? "predicted"
                      : p.recovered
                        ? "reacquired"
                        : "tracked",
          ...[entry.name, entry.number, entry.position, entry.team].map(safe),
        ].join(","),
      );
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([rows.join("\n")], { type: "text/csv" }),
  );
  a.download = "player-track.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
};
window.addEventListener("resize", () => {
  if (ready && mode === "idle") draw();
});
window.addEventListener("pagehide", () => {
  request++;
  if (stream) endFeed();
  else if (ready) pause("Paused.");
});
Pick.setup();
setupStudio();
setupPanel();
FilmLibrary.initial();
FilmModel.init();
