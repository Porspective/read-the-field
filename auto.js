"use strict";
// Video analysis runs on the undecorated frame. Each reply belongs to one source
// and one capture timestamp, even if the decoder advances during inference.
let snapRequest;
function loadSnaps() {
  return (snapRequest ??= fetch("snaps.json?v=1")
    .then((r) => {
      if (!r.ok) throw Error("Play history unavailable");
      return r.json();
    })
    .catch((e) => {
      snapRequest = null;
      throw e;
    }));
}
const AutoFilm = (() => {
  const get = (id) => document.getElementById(id);
  let pendingFrame = null,
    suspended = false,
    detector,
    library,
    libraryModel,
    pass = 0,
    enabled = false,
    busy = false,
    ocr = false,
    scans = 0,
    reads = [],
    lastScan = -1,
    lastOCR = -1,
    curated = false;
  let init = false,
    pendingScan = false,
    demo = false,
    lastGroup = null,
    stable = 0,
    epoch = 0;
  let customTrail = false,
    fieldPresent = false,
    shotStart = 0;
  get("trail").addEventListener("change", () => {
    customTrail = true;
  });
  function stop() {
    fieldPresent = false;
    shotStart = stamp;
    pass++;
    pendingFrame = null;
    suspended = false;
    epoch++;
    enabled = init = pendingScan = busy = ocr = false;
    reads = [];
    lastGroup = null;
    stable = scans = 0;
    lastScan = lastOCR = -10;
    get("scanner").hidden = true;
    if (detector) detector.terminate();
    detector = null;
  }
  function sources() {
    if (!library)
      library = Promise.all([
        loadSnaps(),
        (async () => {
          const r = await fetch("results.json");
          if (!r.ok) throw Error("No play archive");
          return r.json();
        })(),
        fetch("identities.json")
          .then((r) => r.json())
          .catch(() => null),
      ])
        .then(([data, scores, roster]) => ({
          teams: data.teams,
          model: Scout.archive(data, scores, roster),
          resolve: (board) => FilmIdentity.resolve(board, data, scores),
        }))
        .catch((e) => {
          library = null;
          throw e;
        });
    return library;
  }
  const text = (id, value) => {
    if (get(id).textContent !== value) get(id).textContent = value;
  };
  function status(value) {
    text("scanning", value);
  }
  function describe() {
    get("scanner").hidden = false;
    get("switchScan").setAttribute("aria-pressed", String(enabled));
    text("switchScan", curated ? "Try Auto" : enabled ? "Auto on" : "Auto off");
    get("rescan").hidden = curated || !enabled;
    get("scanInfo").hidden = curated || !enabled;
  }
  function open(example = false, unmarked = false) {
    stop();
    curated = example;
    if (!customTrail) get("trail").value = example ? "all" : "0.6";
    demo = unmarked;
    enabled = !curated;
    describe();
    if (curated) {
      status("Guided example · Try Auto to analyze the raw video.");
      return;
    }
    text("visionStats", "Looking for players");
    text(
      "scoreStats",
      FilmLibrary.paused
        ? FilmLibrary.current.key === "buffalo"
          ? "Situation from NFL game book"
          : "No broadcast scoreboard"
        : "Reading scoreboard",
    );
    status("Scanning on this device…");
    init = !count() && !FilmLibrary.paused;
    scan(true);
  }
  function cancelStart() {
    init = false;
  }
  function currentAuto() {
    return enabled && !curated;
  }
  function change() {
    GameRoom.reset();
    if (curated) {
      openFilm(null, true, FilmLibrary.current || FilmLibrary.guided);
      return;
    }
    if (enabled) {
      stop();
      describe();
      GameRoom.state();
      status("Automatic scans paused. Your tracks are still available.");
      if (ready) draw();
      return;
    }
    open(false, demo);
  }
  function suspend() {
    suspended = true;
  }
  function watch(img) {
    // Save a short sequence only while a detector pass is in flight.
    // A person can move several helmet widths before the worker returns.
    if (
      pendingFrame &&
      stamp > pendingFrame.time &&
      stamp - pendingFrame.time <= 0.3 &&
      pendingFrame.frames.length < 8
    ) {
      pendingFrame.frames.push({ time: stamp, img: img || pixels() });
    }
    if (
      !currentAuto() ||
      !ready ||
      v.seeking ||
      endedFeed ||
      mode === "review" ||
      mode === "repeat" ||
      scoutOpen()
    )
      return;
    if (overheadView && mode === "track") {
      // Two downs can share one continuous camera. Check for a fresh
      // formation after a play or when many tracks have left the shot.
      if (!GameRoom.enabled || stamp - lastScan < 0.7 || busy) return;
      // Missing observations during a short dropout do not indicate a new down.
      // Give the same-shot matcher its bounded recovery window first.
      if (players.some((a) => a.model?.dormant)) return;
      lastScan = stamp;
      const boxes = Overhead.detect(img || pixels(), raw.width, raw.height);
      if (!GameEngine.overhead(boxes, raw.width, raw.height)) return;
      const current = players
        .map((a) => positionAt(a))
        .filter((p) => p && !p.predicted);
      const matches = boxes.filter((b) =>
        current.some((p) => Math.hypot(b.cx - p.x, b.cy - p.y) < b.h),
      ).length;
      if (
        matches < boxes.length * 0.4 ||
        (!GameRoom.active && current.length < boxes.length * 0.75)
      ) {
        GameRoom.finish("New lineup");
        for (const a of players)
          if (a.auto && !a.chosen && !a.edited) {
            a.model = null;
            a.restart = true;
            a.lost = true;
          }
        scan(false, true);
      }
      return;
    }
    if (pendingScan || (!stream && mode === "idle")) return;
    if (stamp < lastScan - 0.1) {
      lastScan = lastOCR = -10;
      epoch++;
      lastGroup = null;
    }
    if (stamp - lastScan >= 0.32 && !busy) scan(false);
  }
  function scoutOpen() {
    return get("scout").open || get("editor").open;
  }
  function sampleData(detailed) {
    const img = pixels(),
      w = raw.width,
      h = raw.height;
    return {
      img,
      w,
      h,
      field: overheadView
        ? { overhead: true }
        : Vision.terrain(img, w, h, detailed),
      time: stamp,
      token: pass,
      epoch,
      cycle,
    };
  }
  function infer(frame, tiles) {
    return new Promise((resolve, reject) => {
      const worker = (detector ??= new Worker("detector.js?v=12"));
      const timer = setTimeout(() => {
        worker.terminate();
        if (detector === worker) detector = null;
        reject(Error("Model timed out"));
      }, 24000);
      worker.onmessage = ({ data }) => {
        clearTimeout(timer);
        if (data.error) reject(Error(data.error));
        else resolve(data.boxes);
      };
      worker.onerror = () => {
        clearTimeout(timer);
        worker.terminate();
        if (detector === worker) detector = null;
        reject(Error("Worker unavailable"));
      };
      worker.postMessage({ frame, tiles }, [frame]);
    });
  }
  async function scan(first, rescan = false) {
    if (!enabled || !ready || busy || v.seeking) return;
    busy = true;
    const s = sampleData(first && !stream && mode === "idle");
    if (
      !FilmLibrary.current &&
      mode !== "track" &&
      (first || rescan || !overheadView || !fieldPresent)
    ) {
      const force = !!document.getElementById("skyFile").dataset.forced;
      const boxes = Overhead.detect(s.img, s.w, s.h);
      const sky = force || GameEngine.overhead(boxes, s.w, s.h);
      if (sky) s.boxes = boxes;
      if (overheadView !== sky) {
        overheadView = sky;
        s.field = sky
          ? { overhead: true }
          : Vision.terrain(s.img, s.w, s.h, first);
      }
    }
    fieldPresent = !!s.field && (!overheadView || !!s.boxes?.length);
    s.frames = [];
    pendingFrame = s;
    lastScan = s.time;
    const isNew = () => s.token === pass && s.epoch === epoch && ready;
    let incoming;
    if (
      !overheadView &&
      !FilmLibrary.paused &&
      !ocr &&
      (first || stamp - lastOCR >= 2.1)
    ) {
      ocr = true;
      lastOCR = stamp;
      const bands = ScoreReader.bands(raw);
      incoming = Promise.race([
        ScoreReader.read(bands),
        new Promise((_, reject) =>
          setTimeout(() => reject(Error("Text timeout")), 16000),
        ),
      ])
        .then((x) => ({ text: x }))
        .catch(() => ({ failed: true }))
        .finally(() => {
          if (s.token === pass) ocr = false;
        });
    }
    const db =
      FilmLibrary.paused || overheadView ? null : sources().catch(() => null);
    let group = [],
      failure = false;
    try {
      if (overheadView) {
        group = s.boxes || Overhead.detect(s.img, s.w, s.h);
        fieldPresent = group.length >= 5;
      } else if (s.field) {
        const frame = await createImageBitmap(raw);
        if (!isNew()) {
          frame.close();
          if (s.token === pass) busy = false;
          return;
        }
        const boxes = await infer(frame, s.field.tiles);
        if (!isNew()) {
          if (s.token === pass) busy = false;
          return;
        }
        group = Vision.onField(boxes, s.img, s.w, s.h, s.field, true);
        if (!FilmLibrary.paused)
          group = group.map((b) =>
            FilmIdentity.refine(b, s.img, s.w, s.h, s.field),
          );
      }
    } catch (e) {
      failure = true;
      console.warn("Player detection unavailable", String(e));
    }
    if (pendingFrame === s) pendingFrame = null;
    if (s.token === pass) busy = false;
    if (!isNew()) return;
    const candidates = overheadView
      ? group
      : Vision.heads(group, FilmLibrary.paused && first);
    const closeView = group.some((b) => b.close);
    const scene = group.length >= 3 || closeView;
    const settled =
      scene &&
      lastGroup &&
      group.filter((b) =>
        lastGroup.some((a) => Math.hypot(a.x - b.x, a.y - b.y) < b.h * 0.18),
      ).length >= Math.max(3, group.length * 0.48);
    stable = settled ? stable + 1 : 0;
    const lineup =
      scene &&
      group.length >= 5 &&
      !group.some((b) => b.h > s.w * 0.17) &&
      (first || stable >= 1);
    lastGroup = scene ? group : null;
    scans++;

    const validTime = () =>
      stream
        ? stamp - s.time < 0.43
        : stamp >= s.time - 0.001 && stamp - s.time < 0.43;
    if (
      !overheadView &&
      !failure &&
      validTime() &&
      s.cycle === cycle &&
      !suspended &&
      !scoutOpen() &&
      mode === "track" &&
      players.some((a) => a.auto)
    ) {
      if (s.field) reconcile(s, candidates);
      else
        for (const a of players)
          if (a.auto && a.model) {
            a.auto.unverified = (a.auto.unverified || 0) + 1;
            if (a.auto.unverified >= 4 && a.model.gap > 0) {
              a.model = null;
              a.lost = true;
            }
          }
    }
    if (
      !suspended &&
      !failure &&
      validTime() &&
      s.cycle === cycle &&
      scene &&
      !scoutOpen()
    ) {
      if (
        !count() &&
        players.length === 1 &&
        !players[0].edited &&
        (candidates.length >= 2 || (closeView && candidates.length)) &&
        !inking
      )
        seed(s, candidates);
      else {
        if (
          !inking &&
          (rescan ||
            settled ||
            ((group.length >= 4 || closeView) && stamp - s.time < 0.3))
        )
          refill(s, candidates, rescan);
      }
    }
    if (
      first &&
      FilmLibrary.current?.mark &&
      stamp < 0.05 &&
      s.cycle === cycle &&
      !count() &&
      players.length === 1 &&
      !players[0].edited &&
      !inking &&
      !scoutOpen()
    )
      startMark();
    text(
      "visionStats",
      failure
        ? "Detector unavailable"
        : scene
          ? (s.field.snow ? "Snow · " : "") +
            group.length +
            (group.length === 1 ? " field candidate" : " field candidates")
          : "Waiting for a wider field view",
    );
    status(
      failure
        ? "Manual tracking available"
        : !scene
          ? "Looking for the field…"
          : players.some((a) => a.auto)
            ? players.filter((a) => positionAt(a)).length +
              (players.filter((a) => positionAt(a)).length === 1
                ? " active track · "
                : " active tracks · ") +
              scans +
              (scans === 1 ? " scan" : " scans")
            : "Scan complete",
    );
    s.frames.length = 0;
    // The library has no broadcast scorebug. Keep its video tracking
    // independent of the optional game archive and OCR worker.
    if (overheadView) {
      text("scoreStats", "Overhead · No scoreboard");
      status(
        failure
          ? "Detection unavailable"
          : scene
            ? "Overhead · " + group.length + " at scan"
            : "Pause before the snap and rescan",
      );
      draw();
      if (
        first &&
        init &&
        !stream &&
        mode === "idle" &&
        !scoutOpen() &&
        !inking &&
        !atFinish()
      ) {
        init = false;
        run(players.some(canTrack) ? "track" : "play");
      }
      return;
    }
    if (FilmLibrary.paused) {
      draw();
      return;
    }
    const shape = formationAt(s.time);
    const gun = lineup && validTime() && s.cycle === cycle ? shape.gun : -1;
    const lib = await db;
    if (!isNew()) return;
    if (lib) libraryModel = lib.model;
    const r = incoming && (await incoming);
    if (!isNew()) return;
    const previous = reads.findLast((x) => x.t <= s.time + 0.001);
    // OCR runs less often than the detector. A stable formation can
    // complete the same recent read between two scoreboard scans.
    const recent =
      previous && previous.epoch === s.epoch && s.time - previous.t < 2.5;
    const board =
      r?.text && lib
        ? Scout.parse(r.text, lib.teams)
        : !r && gun === 1 && recent && previous.gun !== 1
          ? previous.context
          : null;
    if (board?.scores && !Object.keys(board.teamScores).length)
      board.teamScores = lib.resolve(board) || {};
    if (r) {
      const teams = board ? Object.keys(board.teamScores) : [];
      text(
        "scoreStats",
        r.failed
          ? "Text reader unavailable"
          : board?.down
            ? [
                ...teams.map((t) => t + " " + board.teamScores[t]),
                board.q ? "Q" + board.q : "",
                board.sec !== null
                  ? Math.floor(board.sec / 60) +
                    ":" +
                    String(board.sec % 60).padStart(2, "0")
                  : "",
                ["", "1st", "2nd", "3rd", "4th"][board.down] +
                  " & " +
                  board.yards,
              ]
                .filter(Boolean)
                .join(" · ")
            : "No readable down",
      );
    }
    if (!lib) text("scoreStats", "Play archive unavailable");
    const credible = board?.down && board.yards;
    if (lib && (credible || gun === 1)) {
      const g = gun;
      const guess = lib.model.read(credible ? board : null, g);
      if (guess) {
        // A single misread of a team, the quarter or clock must not restart
        // the comparison timer. Keep a strong read through brief OCR dropouts.
        const sig = credible ? [board.down, board.yards].join("/") : "shape";
        if (
          !previous ||
          (rescan && credible) ||
          s.time - previous.t > 16 ||
          (previous.sig !== sig &&
            credible &&
            (!previous.board || s.time - previous.t > 8)) ||
          (guess.idx != null && previous.guess.idx == null) ||
          (g === 1 &&
            previous.gun !== 1 &&
            previous.sig === sig &&
            s.time - previous.t < 2.5)
        ) {
          reads.push({
            t: s.time,
            guess,
            sig,
            board: !!credible,
            gun: g,
            observed: shape.n,
            context: credible ? board : null,
            epoch: s.epoch,
            down: board?.down,
            yards: board?.yards,
            model: lib.model,
          });
          reads.sort((a, b) => a.t - b.t);
        }
      }
    }
    if (!isNew()) return;
    draw();
    if (first && init) {
      init = false;
      if (
        !stream &&
        mode === "idle" &&
        s.cycle === cycle &&
        !scoutOpen() &&
        !inking &&
        Math.abs(stamp - s.time) < 0.001 &&
        !atFinish()
      ) {
        if (players.some(canTrack)) run("track");
        else run("play");
      }
    }
  }
  function advance(s, b) {
    const p = headOf(b);
    if (stamp <= s.time + 0.001) return p;
    if (stamp - s.time > 0.3) return null;
    // Match in timestamp order so the current image never receives an
    // uncorrected box from a past frame. Reject an ambiguous propagation.
    const m = new FieldTrack(
      s.img,
      s.w,
      s.h,
      clamp(Math.round(p.x), 10, s.w - 11),
      clamp(Math.round(p.y), 10, s.h - 11),
      s.time,
      b.h,
    );
    let end = null;
    for (const frame of s.frames) {
      end = m.step(frame.img, frame.time);
      if (!end || end.lost) return null;
    }
    if (!end || end.predicted || stamp - end.t > 0.045) return null;
    return end;
  }
  function seed(s, boxes) {
    if (!enabled || !ready || v.seeking) return;
    const img = stream || stamp !== s.time ? pixels() : s.img;
    const found = [];
    // For a library opening only, use its existing hand mark to choose
    // the featured player. Every subsequent position comes from the video.
    const start =
      s.time < 0.05 && FilmLibrary.paused && FilmLibrary.current?.mark;
    const distance = (b) => Math.hypot(b.cx - start[0], b.cy - start[1]);
    if (start && boxes.length) {
      const nearest = boxes.reduce((a, b) =>
        distance(a) < distance(b) ? a : b,
      );
      if (distance(nearest) < nearest.h * 0.48)
        boxes = [
          { ...nearest, cx: start[0], cy: start[1], marked: true },
          ...boxes.filter((b) => b !== nearest),
        ];
    }
    for (const b of boxes) {
      const head = advance(s, b);
      if (!head) continue;
      const i = found.length;
      const a = player("Track " + (i + 1), "", "", "", i);
      a.auto = {
        height: b.h,
        rgb: b.rgb,
        light: b.light,
        upper: b.upper,
        strongInk: b.strongInk,
      };
      if (overheadView) a.color = b.upper ? palette.Cyan : palette.Lime;
      a.style = "focus";
      markHelmet(a, head.x, head.y, img);
      const p = a.points[0];
      p.height = b.h;
      p.light = b.light;
      p.segmentStart = true;
      p.manual = !!b.marked;
      p.detected = !b.marked;
      p.libraryMark = !!b.marked;
      p.error = null;
      found.push(a);
    }
    if (!found.length) return;
    players = found;
    choose(players[0]);
    if (stream || mode === "play") {
      cameraStart(img);
      limit = Infinity;
      mode = "track";
    }
    note(
      overheadView
        ? "Cyan and lime mark each side at the snap. Tap a marker to follow a player."
        : start && found[0].points[0].libraryMark
          ? "Track 1 starts on a hand-marked player. The video drives the rest of the path."
          : "Tracks are numbered by detection. Choose Move to correct a track.",
    );
  }
  function headOf(b) {
    return { x: b.cx, y: b.cy };
  }
  // Reuse a vacant numbered slot only after a gap. A new segment is a
  // separate detection and makes no assertion about the previous identity.
  function refill(s, boxes, explicit) {
    // A user correction reserves just that slot. Continue finding the
    // rest of the formation when the camera widens.
    const initial = players.length;
    const starting = mode === "play";
    const restarted = new Set();
    const slots = players.filter(
      (a) =>
        a.auto &&
        !a.chosen &&
        !a.edited &&
        (!a.points.length ||
          ((explicit ||
            a.restart ||
            // Playing beyond a previously tracked range after a seek.
            (mode === "play" && s.time - a.points.at(-1).t > 0.21) ||
            (a.lost &&
              stamp - a.points.at(-1).t >
                (boxes.some((b) => b.close) ? 0.25 : 0.78))) &&
            a.points.at(-1).t <= stamp + 0.001)),
    );
    const ceiling = Math.min(
      Vision.capacity,
      boxes.length +
        players.filter((a) => !a.auto || a.chosen || a.edited).length,
    );
    if (!slots.length && initial >= ceiling) return;
    const occupied = players
      .filter((a) => !slots.includes(a))
      .map((a) => positionAt(a, s.time))
      .filter(Boolean);
    const img = stamp === s.time ? s.img : pixels();
    let changed = false;
    for (const b of boxes) {
      if (!slots.length && players.length >= ceiling) break;
      if (occupied.some((p) => Math.hypot(p.x - b.cx, p.y - b.cy) < b.h * 0.26))
        continue;
      const next = advance(s, b);
      if (!next) continue;
      let a = slots.shift();
      if (!a) {
        const i = players.length;
        a = player("Track " + (i + 1), "", "", "", i);
        players.push(a);
      }
      restarted.add(a);
      occupied.push({ x: b.cx, y: b.cy });
      a.restart = false;
      a.auto = {
        height: b.h,
        rgb: b.rgb,
        light: b.light,
        upper: b.upper,
        strongInk: b.strongInk,
      };
      if (overheadView) a.color = b.upper ? palette.Cyan : palette.Lime;
      markHelmet(a, next.x, next.y, img);
      Object.assign(a.points.at(-1), {
        manual: false,
        height: b.h,
        light: b.light,
        segmentStart: true,
        detected: true,
        error: null,
      });
      changed = true;
    }
    if (changed) {
      if (starting)
        for (const a of players) {
          if (!restarted.has(a)) {
            a.model = null;
            if (a.points.at(-1)?.t < stamp - 0.055) a.lost = true;
          }
        }
      if (players.length > initial) choose(selected, false);
      if (stream || mode === "play") {
        cameraStart(img);
        limit = Infinity;
        mode = "track";
      }
      note(
        "New detections start separate paths. A track number can follow a different player after a gap.",
      );
    }
  }
  function reconcile(s, boxes) {
    // Compare the detection to the track at the same media time. Only correct
    // small offsets when height, jersey color and position all agree.
    const pairs = [];
    for (const a of players) {
      if (!a.auto || !a.model) continue;
      const p = positionAt(a, s.time);
      if (!p) continue;
      for (const b of boxes) {
        if (b.score < 0.38 || Math.abs(Math.log(b.h / a.auto.height)) > 0.48)
          continue;
        const color = Math.hypot(...b.rgb.map((x, i) => x - a.auto.rgb[i]));
        const h = headOf(b),
          dx = h.x - p.x,
          dy = h.y - p.y,
          dist = Math.hypot(dx, dy);
        if (
          color > (p.predicted ? 65 : 105) ||
          dist > Math.min(58, (p.predicted ? 0.33 : 0.48) * b.h)
        )
          continue;
        pairs.push({
          b,
          a,
          dx,
          dy,
          dist,
          cost: dist / b.h + color / 320 + (p.predicted ? 0.15 : 0),
        });
      }
    }
    const taken = new Set(),
      matched = new Set();
    for (const item of pairs.sort((a, b) => a.cost - b.cost)) {
      const { a, b, dx, dy, dist } = item;
      if (matched.has(a) || taken.has(b)) continue;
      // Adapt to gradual zoom without changing the original jersey signature.
      a.auto.height = 0.45 * a.auto.height + 0.55 * b.h;
      matched.add(a);
      taken.add(b);
      if (
        (!positionAt(a)?.predicted &&
          (dist < Math.min(20, b.h * 0.22) ||
            a.chosen ||
            a.edited ||
            a === selected)) ||
        pairs.some(
          (k) => k !== item && k.b === b && k.cost - item.cost < 0.12,
        ) ||
        pairs.some((k) => k !== item && k.a === a && k.cost - item.cost < 0.13)
      )
        continue;
      const p = positionAt(a);
      if (!p || p.manual || stamp - s.time > 0.3) continue;
      if (p.predicted) {
        // A unique same-color box may bridge a brief miss. Propagate it
        // through the buffered images rather than attaching a stale box.
        const next = advance(s, b);
        if (
          !next ||
          a.points.at(-1) !== p ||
          players.some((o) => {
            const q = o !== a && positionAt(o);
            return (
              q &&
              !q.predicted &&
              Math.hypot(q.x - next.x, q.y - next.y) < 0.23 * b.h
            );
          })
        )
          continue;
        const recovered = {
          ...p,
          x: Math.round(next.x),
          y: Math.round(next.y),
          predicted: false,
          recovered: true,
          detected: true,
          error: null,
        };
        a.points.pop();
        record(a, recovered);
        anchor(a, recovered, pixels());
        continue;
      }
      const point = {
        ...p,
        x: clamp(Math.round(p.x + dx * 0.65), 10, raw.width - 11),
        y: clamp(Math.round(p.y + dy * 0.65), 10, raw.height - 11),
        detected: true,
        error: null,
      };
      if (a.points.at(-1) !== p) continue;
      a.points[a.points.length - 1] = point;
      anchor(a, point, pixels());
    }
    for (const a of players) {
      if (!a.auto || !a.model) continue;
      const p = positionAt(a, s.time);
      if (!p || matched.has(a) || p.predicted) {
        a.auto.empty = a.auto.unverified = 0;
        continue;
      }
      // If the track follows a field marking, the supposed torso will
      // be almost entirely turf. Check beyond the helmet patch as well.
      const nearby = boxes.some(
        (b) => Math.hypot(p.x - b.cx, p.y - b.cy) < 0.58 * b.h,
      );
      let grass = 0;
      const d = Math.max(2, a.auto.height * 0.09);
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          grass += s.field.green(p.x + d * i, p.y + d * j);
      let turf = 0;
      for (let i = -2; i <= 2; i++)
        for (let j = 2; j <= 6; j++)
          turf += s.field.green(p.x + d * i, p.y + d * j);
      a.auto.empty =
        !nearby && (grass >= 8 || turf >= 18) ? (a.auto.empty || 0) + 1 : 0;
      a.auto.unverified = nearby ? 0 : (a.auto.unverified || 0) + 1;
      if (
        (grass === 9 && turf > 21 && !nearby) ||
        a.auto.empty >= 2 ||
        (a.auto.unverified >= 4 &&
          a.model.error > 38 &&
          !a.chosen &&
          a !== selected)
      ) {
        a.lost = true;
        a.model = null;
      }
    }
  }
  function read(t) {
    if (!enabled) return null;
    const cue = reads.findLast((r) => r.t <= t + 0.001);
    if (!cue || cue.t < shotStart || t - cue.t > 16) return null;
    const { guess: g, gun, model } = cue;
    if (g.idx != null) FilmModel.fromBroadcast(g.idx, gun);
    const kind = g.p >= 0.5 ? "Dropback" : "Run",
      pct = Math.round(100 * Math.max(g.p, 1 - g.p));
    const inference = gun === 1 && cue.board ? " · shotgun look" : "";
    const title = g.label + inference;
    const prediction = kind + " " + pct + "%" + (g.area ? " · " + g.area : "");
    if (g.idx != null && t - cue.t >= 5) {
      const result = model.outcome(g.idx);
      return {
        title: "Possible match · " + g.label,
        badge: "POSSIBLE GAME LOG",
        body:
          result.kind +
          " · " +
          (result.kind === kind ? "Call hit" : "Call miss"),
        desc:
          result.detail +
          (result.area ? " · " + result.area : "") +
          " · Predicted " +
          prediction,
        result: true,
      };
    }
    return {
      title,
      badge: cue.board ? "SCOREBOARD" : "EST. ALIGNMENT",
      body: prediction,
      desc:
        (gun === 1 ? cue.observed + " tracks · " : "") +
        g.basis +
        (g.idx != null ? " · Check at +5 s" : ""),
    };
  }
  function detail() {
    if (overheadView && enabled)
      return {
        title: "Overhead analysis",
        desc: "Waiting for a formation to settle.",
      };
    return !enabled
      ? null
      : read(stamp) || {
          title: "Automatic read",
          desc: "Looking for a down and distance or a clear backfield.",
        };
  }
  get("switchScan").onclick = change;
  function rescan(resized = false) {
    if (!currentAuto()) return;
    if (!resized) suspended = false;
    if (pendingScan && !resized) return;
    pendingFrame = null;
    pendingScan = true;
    const token = pass;
    if (!stream) pause("Scanning this frame…");
    const expected = ++epoch;
    lastGroup = null;
    status("Scanning this frame…");
    const retry = () => {
      if (token !== pass || expected !== epoch) return;
      if (busy || ocr || v.seeking) {
        setTimeout(retry, 60);
        return;
      }
      pendingScan = false;
      scan(true, true);
    };
    retry();
  }
  get("rescan").onclick = () => rescan();
  return {
    fieldVisible: () => fieldPresent,
    result: (i) => libraryModel?.outcome(i),
    newShot() {
      shotStart = stamp;
      fieldPresent = false;
      if (!currentAuto()) return;
      epoch++;
      pendingFrame = null;
      lastScan = lastOCR = -10;
      lastGroup = null;
      pendingScan = false;
      status("New camera angle · Scanning…");
      if (!busy) scan(false, true);
    },
    resize: () => rescan(true),
    stop,
    open,
    watch,
    cancelStart,
    suspend,
    resume: () => {
      suspended = false;
    },
    detail,
    situation() {
      const r = enabled && reads.findLast((r) => r.t <= stamp + 0.001);
      return r && stamp - r.t < 16 && r.board ? r : null;
    },
    currentAuto,
    read,
    isExample: () => demo,
  };
})();
