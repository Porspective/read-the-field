"use strict";
const startTrial = (() => {
  const w = 1152,
    h = 648,
    ctx = $("field").getContext("2d");
  let checkpoints = [],
    frame = 0,
    series = 1;
  function pass(boxes, img) {
    const tracks = boxes.map(
      (b) =>
        new Overhead.Track(img, w, h, b.cx, b.cy, 0, b.h, b.upper, b.strongInk),
    );
    return (pixels, t) => {
      const points = Overhead.follow(tracks, pixels, t);
      return tracks.map((m, i) => {
        if (!m) return null;
        const p = points.get(m);
        if (p?.lost) tracks[i] = null;
        return p && !p.lost && !p.predicted ? { x: p.x, y: p.y } : null;
      });
    };
  }
  function compare(points, marks, ids) {
    return marks.flatMap((q, i) => {
      if (!q) return [];
      const p = points[ids[i]];
      const distance = (r) => Math.hypot(p.x - r[0], p.y - r[1]);
      const hit =
        !!p &&
        distance(q) <= 14 &&
        !marks.some((r) => r && distance(r) < distance(q));
      return [{ q, p, hit }];
    });
  }
  function render() {
    const { img, index, runs } = checkpoints[frame];
    ctx.putImageData(img, 0, 0);
    const rows = runs[series];
    for (const { q, p, hit } of rows) {
      function glyph(x, y, kind, color) {
        ctx.save();
        ctx.translate(x, y);
        ctx.beginPath();
        if (kind === "ring") ctx.arc(0, 0, 14, 0, 2 * Math.PI);
        else {
          if (kind === "x") ctx.rotate(Math.PI / 4);
          ctx.moveTo(-13, 0);
          ctx.lineTo(13, 0);
          ctx.moveTo(0, -13);
          ctx.lineTo(0, 13);
        }
        ctx.lineCap = "round";
        ctx.lineWidth = 7;
        ctx.strokeStyle = "#041416";
        ctx.stroke();
        ctx.lineWidth = 4;
        ctx.strokeStyle = color;
        ctx.stroke();
        ctx.restore();
      }
      if (hit) glyph(p.x, p.y, "ring", "#daff59");
      else {
        glyph(...q, "x", "#ff8d6c");
        if (p) glyph(p.x, p.y, "plus", "#ffd164");
      }
    }
    ["clean", "broken"].forEach((key, k) =>
      $(key).setAttribute("aria-pressed", String(series === k)),
    );
    [...$("frames").children].forEach((b, k) =>
      b.setAttribute("aria-pressed", String(k === frame)),
    );
    put(
      "frameLabel",
      (series ? "Interrupted" : "Continuous") +
        " · " +
        (index / 30).toFixed(1) +
        " s",
    );
    put(
      "frameScore",
      rows.filter((r) => r.hit).length +
        " of " +
        rows.length +
        " visible players matched at this instant. Select another time or switch passes to compare.",
    );
  }
  $("clean").onclick = () => {
    series = 0;
    render();
  };
  $("broken").onclick = () => {
    series = 1;
    render();
  };
  async function read(url) {
    const response = await fetch(url);
    if (!response.ok) throw Error("Couldn’t load " + url + ".");
    return response;
  }
  function wait(v, event, start) {
    return new Promise((resolve, reject) => {
      function done(e) {
        clearTimeout(timer);
        v.removeEventListener(event, done);
        v.removeEventListener("error", done);
        if (e?.type === event) resolve();
        else
          reject(
            Error("This browser couldn’t decode the WebM sample. Try Chrome."),
          );
      }
      const timer = setTimeout(done, 10000);
      v.addEventListener(event, done);
      v.addEventListener("error", done);
      start();
    });
  }
  let busy = false;
  async function trial() {
    if (busy) return;
    busy = true;
    const key = $("sample").value,
      gap = +$("gap").value;
    const controls = ["sample", "gap", "retry"].map($);
    controls.forEach((b) => (b.disabled = true));
    $("testing").hidden = false;
    $("report").hidden = true;
    $("frames").replaceChildren();
    checkpoints = [];
    frame = 0;
    series = 1;
    ctx.clearRect(0, 0, w, h);
    put("testing", "Opening practice film…");
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    let url;
    try {
      url = URL.createObjectURL(
        await (await read("clips/" + key + ".webm")).blob(),
      );
      await wait(v, "loadeddata", () => {
        v.src = url;
      });
      if (v.videoWidth !== w || v.videoHeight !== h)
        throw Error("Unexpected sample size.");
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const raw = canvas.getContext("2d", { willReadFrequently: true });
      let boxes, clean, broken;
      for (let i = 0; i <= 60; i++) {
        if (i)
          await wait(v, "seeked", () => {
            v.currentTime = i / 10 + 0.01;
          });
        raw.drawImage(v, 0, 0);
        const img = raw.getImageData(0, 0, w, h);
        ctx.putImageData(img, 0, 0);
        put(
          "testing",
          "Tracking both passes · " + (i / 10).toFixed(1) + " / 6.0 s",
        );
        if (!i) {
          boxes = Overhead.detect(img.data, w, h);
          clean = pass(boxes, img.data);
          broken = pass(boxes, img.data);
          continue;
        }
        const full = clean(img.data, i / 10);
        const cut = i < 22 || i >= 22 + gap ? broken(img.data, i / 10) : null;
        if (i >= 30 && i % 5 === 0)
          checkpoints.push({ index: i * 3, img, positions: [full, cut] });
      }
      // Labels are loaded only once both independent passes have finished.
      const marks = await (await read(key + "-checks.json")).json();
      const ids = marks[0].map(([x, y]) => {
        const dist = boxes.map((b) => Math.hypot(b.cx - x, b.cy - y));
        const best = Math.min(...dist);
        return best < 10 ? dist.indexOf(best) : -1;
      });
      const totals = [0, 0];
      let count = 0;
      checkpoints = checkpoints.filter((c) => marks[c.index]);
      for (const [i, c] of checkpoints.entries()) {
        c.runs = c.positions.map((ps, j) => {
          const rows = compare(
            ps,
            marks[c.index],
            ids.map((id) =>
              ids.indexOf(id) === ids.lastIndexOf(id) ? id : -1,
            ),
          );
          totals[j] += rows.filter((r) => r.hit).length;
          return rows;
        });
        count += c.runs[0].length;
        const btn = document.createElement("button");
        btn.textContent = (c.index / 30).toFixed(1) + "s";
        btn.onclick = () => {
          frame = i;
          render();
        };
        $("frames").append(btn);
      }
      put(
        "matchCount",
        num(count) +
          " checks across " +
          checkpoints.length +
          " moments. Select a pass below.",
      );
      ["clean", "broken"].forEach(
        (id, j) =>
          ($(id).querySelector("b").textContent = totals[j] + " / " + count),
      );
      const d = totals[1] - totals[0];
      put(
        "effect",
        "Skipping " +
          gap +
          " samples at 10 fps gave " +
          (d === 0
            ? "the same number of matches"
            : Math.abs(d) + (d < 0 ? " fewer" : " more") + " matches") +
          ".",
      );
      $("testing").hidden = true;
      $("report").hidden = false;
      render();
    } catch (e) {
      put("testing", e.message + " Run the test again to retry.");
    } finally {
      if (url) URL.revokeObjectURL(url);
      v.removeAttribute("src");
      v.load();
      controls.forEach((b) => (b.disabled = false));
      busy = false;
    }
  }
  $("sample").onchange = $("gap").onchange = $("retry").onclick = trial;
  return trial;
})();
