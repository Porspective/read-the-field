"use strict";
const GameRoom = (() => {
  const el = (id) => document.getElementById(id);
  const clock = (t) =>
    [Math.floor(t / 60), String(Math.floor(t % 60)).padStart(2, "0")].join(":");
  const probability = (r) =>
    r.call + " " + Math.round(100 * Math.max(r.p, 1 - r.p)) + "%";
  const make = (tag, text) => {
    const n = document.createElement(tag);
    n.textContent = text;
    return n;
  };
  const tiny = document.createElement("canvas");
  tiny.width = 32;
  tiny.height = 18;
  const brush = tiny.getContext("2d", { willReadFrequently: true });
  brush.imageSmoothingQuality = "high";
  let book,
    key,
    live,
    done,
    seq = 0,
    selectedRow,
    previous,
    cutAt = 0,
    fast = false,
    emptySince = null,
    prune = 0,
    db,
    volatile = false;
  const log = el("gameLog");
  function storage() {
    if (!db)
      db = new Promise((resolve, reject) => {
        const req = indexedDB.open("field-games", 1);
        req.onupgradeneeded = () => req.result.createObjectStore("plays");
        req.onerror = req.onblocked = () =>
          reject(Error("Local history unavailable"));
        req.onsuccess = () => resolve(req.result);
      });
    return db;
  }
  async function save(row) {
    if (live) return;
    const id = key,
      current = book;
    try {
      const con = await storage();
      const tx = con.transaction("plays", "readwrite");
      tx.objectStore("plays").put(row, id + "/" + row.start);
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onabort = tx.onerror = reject;
      });
      if (current === book) summary();
    } catch {
      if (current === book) {
        volatile = true;
        summary();
      }
    }
  }
  function open(id, feed) {
    key = id;
    live = feed;
    done = fast = volatile = false;
    previous = selectedRow = emptySince = null;
    prune = cutAt = seq = 0;
    jerseyAt = -1;
    el("jumpLog").hidden = log.hidden = !key;
    book = key ? new GameEngine.Session() : null;
    if (!book) return;
    el("gameSearch").value = "";
    el("routeDetail").hidden = true;
    render();
    state();
    const target = book;
    if (!feed)
      storage()
        .then((con) => {
          if (target !== book) return;
          const req = con
            .transaction("plays")
            .objectStore("plays")
            .getAll(IDBKeyRange.bound(key + "/", key + "/~"));
          req.onsuccess = () => {
            if (target !== book) return;
            for (const row of req.result)
              if (!book.rows.some((r) => Math.abs(row.start - r.start) < 1.2))
                book.rows.push(row);
            book.rows.sort((a, b) => a.start - b.start);
            render();
          };
          req.onerror = () => {
            if (target === book) {
              volatile = true;
              summary();
            }
          };
        })
        .catch(() => {
          if (target === book) {
            volatile = true;
            summary();
          }
        });
  }
  function summary() {
    const n = book.rows.length;
    el("jumpLog").textContent = "Game log" + (n ? " (" + n + ")" : "") + " ↓";
    el("gameCount").textContent = n + " " + (n === 1 ? "play" : "plays");
    const calls = book.rows.filter((r) => r.outcome !== "Unknown");
    const passes = calls.filter((r) => r.outcome === "Dropback").length;
    el("gameStats").textContent = [
      calls.length
        ? "Estimated · " +
          passes +
          (passes === 1 ? " dropback · " : " dropbacks · ") +
          (calls.length - passes) +
          (calls.length - passes === 1 ? " run" : " runs")
        : "",
      n - calls.length ? n - calls.length + " unclear" : "",
      book.duplicates
        ? book.duplicates +
          (book.duplicates === 1
            ? " likely replay excluded"
            : " likely replays excluded")
        : "",
      n
        ? volatile
          ? "Session only"
          : live
            ? "Live session"
            : "Saved on device"
        : "",
    ]
      .filter(Boolean)
      .join(" · ");
    el("gameExport").disabled = !n;
  }
  function show(row) {
    selectedRow = row;
    el("routeDetail").hidden = false;
    const scrub = el("routeSeek");
    scrub.value = scrub.max = (row.end - row.start).toFixed(2);
    plot(row, +scrub.value);
    describe(row);
  }
  const slider = el("routeSeek");
  let dragging = false;
  slider.oninput = () => {
    if (!selectedRow) return;
    dragging = true;
    plot(selectedRow, +slider.value);
  };
  slider.onchange = () => {
    dragging = false;
    if (selectedRow && !live && ready && !endedFeed)
      move(selectedRow.start + Number(slider.value));
  };
  slider.onblur = slider.onpointercancel = () => {
    dragging = false;
  };
  function syncPlot() {
    if (!selectedRow || live || dragging || !log.querySelector("details").open)
      return;
    const dt = stamp - selectedRow.start;
    if (dt < -0.8 || dt > +slider.max + 0.4) return;
    const t = Math.min(+slider.max, Math.max(dt, 0));
    if (Math.abs(t - slider.value) < 0.009) return;
    slider.value = t;
    plot(selectedRow, t);
  }
  function plot(row, t) {
    el("routeStamp").textContent = "+" + t.toFixed(2) + " s";
    const canvas = el("routeMap"),
      ctx = canvas.getContext("2d"),
      w = canvas.width,
      h = canvas.height;
    ctx.fillStyle = "#122f2d";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#89bcb333";
    ctx.lineWidth = 1;
    for (let i = 1; i < 10; i++) {
      ctx.beginPath();
      ctx.moveTo((i * w) / 10, 0);
      ctx.lineTo((i * w) / 10, h);
      ctx.stroke();
    }
    for (const path of row.paths) {
      ctx.strokeStyle = ctx.fillStyle = path.side === 1 ? "#daff59" : "#65ecff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      let last = -1,
        tip = null;
      for (const [dt, x, y] of path.xy) {
        if (dt > t + 0.001) break;
        tip = [(x * w) / 1000, (y * h) / 1000];
        if (dt - last > 0.51) ctx.moveTo((x * w) / 1000, (y * h) / 1000);
        else ctx.lineTo((x * w) / 1000, (y * h) / 1000);
        last = dt;
      }
      ctx.stroke();
      const [, x, y] = path.xy[0];
      ctx.beginPath();
      ctx.arc((x * w) / 1000, (y * h) / 1000, 3.2, 0, Math.PI * 2);
      ctx.fill();
      if (tip && t - last < 0.32) {
        ctx.beginPath();
        ctx.arc(...tip, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#0a1e22";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
  }
  function describe(row) {
    const info = el("routeText");
    const nums = row.paths.map((p) => p.number).filter(Boolean);
    const prior = book.rows.filter((r) => r.start < row.start).at(-1);
    const newNumbers = nums.filter(
      (n) => prior && !prior.paths.some((p) => p.number === n),
    );
    info.replaceChildren(
      make(
        "strong",
        clock(row.start) + " – " + clock(row.end) + " · " + row.look,
      ),
      make("span", row.players + " tracks · " + row.reason),
      make(
        "span",
        "Forecast · " +
          probability(row) +
          " · " +
          row.basis +
          (row.prior ? " + " + row.prior + " earlier similar plays" : ""),
      ),
      make(
        "span",
        row.source +
          (row.outcome !== "Unknown" ? " · " + row.outcome : "") +
          (row.detail ? " · " + row.detail : ""),
      ),
      make(
        "span",
        live
          ? "Drag to review paths. Live video keeps playing. Paths include camera motion."
          : "Drag to preview paths. Release to seek the film. Paths include camera motion.",
      ),
    );
    if (nums.length)
      info.append(
        make(
          "span",
          "Possible jerseys · " +
            nums.join(", ") +
            (newNumbers.length ? " · Newly seen " + newNumbers.join(", ") : ""),
        ),
      );
  }
  function render() {
    summary();
    const box = el("gameRows"),
      filter = el("gameSearch").value.trim().toLowerCase();
    box.replaceChildren();
    for (const [i, r] of book.rows.entries()) {
      const label = r.context || r.look;
      const outcome =
        r.source === "Motion estimate"
          ? r.outcome + " ?"
          : r.outcome === "Unknown"
            ? "Unclear"
            : r.outcome + " *";
      if (
        filter &&
        ![
          i + 1,
          clock(r.start),
          label,
          r.look,
          r.detail,
          r.call,
          outcome,
          ...r.paths.map((p) => p.number),
        ]
          .join(" ")
          .toLowerCase()
          .includes(filter)
      )
        continue;
      const b = document.createElement("button");
      b.append(
        make("span", clock(r.start)),
        make("strong", label),
        make("span", probability(r)),
        make("span", outcome),
      );
      b.title =
        (live || endedFeed ? "Show paths" : "Review from before the snap") +
        " · " +
        r.players +
        " tracks";
      b.onclick = () => {
        show(r);
        if (!live && ready) move(Math.max(0, r.start - 0.65));
      };
      box.prepend(b);
    }
    if (!box.children.length)
      box.append(
        make(
          "p",
          filter
            ? "No matching plays."
            : done
              ? "No clear snaps found."
              : "Plays appear as the action ends.",
        ),
      );
    if (done && book.rows.length && !selectedRow) show(book.rows.at(-1));
  }
  function state() {
    if (!book) return;
    const active = book.active || book.next;
    const msg = done
      ? "Complete"
      : !AutoFilm.currentAuto()
        ? "Auto off"
        : fast
          ? "Skipping break"
          : book.active
            ? "In play"
            : book.next
              ? "Set"
              : "Finding formation";
    el("gameState").textContent = msg;
    el("gameCall").textContent = active
      ? probability(active) + " · " + (active.context || active.look)
      : "";
  }
  function fingerprint() {
    brush.drawImage(raw, 0, 0, 32, 18);
    const d = brush.getImageData(0, 0, 32, 18).data;
    let s = "";
    for (let i = 0; i < d.length; i += 4)
      s += String.fromCharCode(33 + (d[i + 1] >> 3));
    return s;
  }
  function setFast(value) {
    if (value === fast) return;
    fast = value;
    if (!stream) v.playbackRate = value ? 4 : +el("rate").value;
  }
  function finish(reason) {
    if (!book) return;
    const row = book.close(stamp, reason, AutoFilm.result);
    if (row) save(row);
    previous = null;
    cutAt = stamp;
    emptySince = null;
    if (reason === "End of film" || reason === "Feed ended") {
      done = true;
      setFast(false);
    }
    render();
    state();
  }
  function reset() {
    if (!book) return;
    book.reset();
    previous = null;
    cutAt = stamp;
    emptySince = null;
    setFast(false);
    state();
  }
  function segment(a) {
    a.ticket = ++seq;
    a.jersey = null;
    a.votes = {};
    a.checkedAt = -1;
  }
  // Only attempt legible, isolated jersey crops in a sideline shot. Repeated
  // observations of a uniform number are a clue, never proof of a person's name.
  let jerseyBusy = false,
    jerseyAt = -1;
  async function readJersey() {
    if (overheadView || !book || jerseyBusy || stamp - jerseyAt < 0.38) return;
    const targets = players.filter(
      (a) =>
        a.auto &&
        !a.jersey &&
        a.auto.height >= 110 &&
        a.model &&
        !a.model.gap &&
        positionAt(a) &&
        !a.edited,
    );
    targets.sort((a, b) => (a.checkedAt ?? -1) - (b.checkedAt ?? -1));
    const a = targets[0];
    if (!a) return;
    const p = positionAt(a),
      h = a.auto.height,
      side = a.auto.light > 140 ? "Light" : "Dark";
    const x = p.x - h * 0.155,
      y = p.y + h * 0.115,
      w = 0.31 * h,
      height = 0.23 * h;
    if (x < 0 || y < 0 || x + w >= raw.width || y + height >= raw.height)
      return;
    const canvas = document.createElement("canvas");
    canvas.width = 200;
    canvas.height = 156;
    const g = canvas.getContext("2d");
    g.fillStyle = "white";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.filter =
      (side === "Dark" ? "invert(1) " : "") + "grayscale(1) contrast(2)";
    g.drawImage(raw, x, y, w, height, 10, 10, 180, 136);
    const id = a.ticket,
      target = book;
    jerseyBusy = true;
    jerseyAt = a.checkedAt = stamp;
    try {
      const digits = await ScoreReader.number(canvas);
      if (!digits || target !== book || id !== a.ticket || !a.model || a.edited)
        return;
      const label = side + " #" + digits;
      a.votes[label] = (a.votes[label] || 0) + 1;
      if (
        a.votes[label] >= 2 &&
        !players.some((other) => other.jersey === label && positionAt(other))
      )
        a.jersey = label;
    } catch {
      /* Number reading is optional. Keep tracking when OCR cannot load. */
    } finally {
      jerseyBusy = false;
    }
  }

  function tick() {
    if (
      !book ||
      !AutoFilm.currentAuto() ||
      mode === "repeat" ||
      mode === "review" ||
      (!stream && mode === "idle")
    )
      return;
    if (previous != null && stamp >= previous && stamp - previous < 0.18)
      return;
    if (previous != null && (stamp < previous || stamp - previous > 1.2))
      reset();
    previous = stamp;
    done = false;
    readJersey();
    const points = [];
    for (const a of players) {
      const p = positionAt(a);
      if (!p || p.predicted || p.archived) continue;
      points.push({
        id: a.ticket,
        number: a.jersey,
        side: overheadView ? (a.auto?.upper ? 0 : 1) : p.light > 140 ? 1 : 0,
        x: Math.round((1000 * p.x) / raw.width),
        y: Math.round((1000 * p.y) / raw.height),
      });
    }
    const read = AutoFilm.situation();
    const valid =
      read && read.t >= cutAt && read.t <= stamp && stamp - read.t < 8;
    const g = valid ? read.guess : null;
    const before = book.duplicates;
    const row = book.sample(
      {
        t: stamp,
        points,
        sky: overheadView,
        gun: formationAt().gun,
        read: g
          ? {
              p: g.p,
              label: g.label,
              idx: g.idx,
              team: g.idx == null ? "" : g.label.split(" ")[0],
              basis: g.basis,
              down: read.down,
            }
          : null,
        print: points.length >= 4 ? fingerprint() : null,
      },
      AutoFilm.result,
    );
    if (row) {
      save(row);
      render();
    } else if (before !== book.duplicates) summary();
    if (!stream && v.duration > 45) {
      if (
        points.length ||
        book.active ||
        mode !== "play" ||
        AutoFilm.fieldVisible()
      )
        emptySince = null;
      else emptySince ??= stamp;
      setFast(emptySince != null && stamp - emptySince > 1.5);
    }
    // Keep the full-rate buffer bounded. Completed snaps retain sampled paths.
    if (stamp - prune > 10 && stamp > 100) {
      prune = stamp;
      for (const a of players) {
        const i = a.points.findIndex((p) => p.t >= stamp - 90);
        if (i !== 0) a.points.splice(0, i < 0 ? a.points.length : i);
      }
      el("csvLabel").textContent = "Recent tracks CSV";
    }
    state();
  }
  el("jumpLog").onclick = () => {
    log.querySelector("details").open = true;
  };
  el("gameSearch").oninput = render;
  el("gameExport").onclick = () => {
    const a = document.createElement("a");
    const rows = book.rows.map(({ prints, ...r }) => r);
    a.href = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            { coordinates: "frame thousandths, time in seconds", plays: rows },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    a.download = "game-breakdown.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };
  function detail() {
    if (!book || !AutoFilm.currentAuto()) return null;
    const item = book.active || book.next;
    if (item)
      return {
        title: item.look + " · " + probability(item),
        desc:
          item.basis +
          (item.prior ? " · " + item.prior + " earlier plays" : ""),
        badge: book.active ? "LOCKED" : "BEFORE SNAP",
        body: probability(item),
      };
    if (done)
      return {
        title: "Game complete",
        desc: "Choose a snap in the log to inspect the paths.",
      };
    return null;
  }
  return {
    detail,
    syncPlot,
    open,
    finish,
    tick,
    segment,
    reset,
    state,
    get enabled() {
      return !!book;
    },
    get rows() {
      return book?.rows || [];
    },
    get active() {
      return book?.active;
    },
    get duplicates() {
      return book?.duplicates || 0;
    },
  };
})();
