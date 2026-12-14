"use strict";
// Rendering is one way. No tag, future frame, tap or route enters the pick.
class DuelOverlay {
  constructor(video, capture, analyze) {
    this.video = video;
    this.capture = capture;
    this.analyze = analyze;
    this.canvas = document.getElementById("overlay");
    this.ctx = this.canvas.getContext("2d");
    this.badge = document.getElementById("trackingCount");
    this.edges = new FieldEdges();
    this.boundaries = true;
    const bounds = document.getElementById("duelEdges");
    bounds.onclick = () => {
      this.boundaries = !this.boundaries;
      bounds.setAttribute("aria-pressed", String(this.boundaries));
      this.draw();
    };
    this.trails = true;
    this.mode = "all";
    this.points = [];
    this.tracks = [];
    fetch("duel-tracks.json")
      .then((r) => r.json())
      .then((d) => {
        this.reels = d;
        this.draw();
      })
      .catch(() => {
        this.unavailable = true;
        this.draw();
      });
    this.buttons = [...document.querySelectorAll("[data-mode]")];
    this.buttons.forEach(
      (b) => (b.onclick = () => this.switch(b.dataset.mode)),
    );
    const trails = document.getElementById("paths");
    trails.onclick = () => {
      this.trails = !this.trails;
      trails.setAttribute("aria-pressed", String(this.trails));
      this.draw();
    };
    const slow = document.getElementById("slow");
    slow.onclick = () =>
      (video.playbackRate = video.playbackRate === 0.5 ? 1 : 0.5);
    video.addEventListener("ratechange", () =>
      slow.setAttribute("aria-pressed", String(video.playbackRate === 0.5)),
    );
    this.next = document.getElementById("cyclePlayer");
    this.next.onclick = () => {
      const index = this.points.findIndex((p) => p.id === this.focus);
      if (this.points.length)
        this.select(this.points[(index + 1) % this.points.length]);
    };
    this.canvas.onclick = (e) => this.pick(e);
    new ResizeObserver(() => this.draw()).observe(this.canvas);
    video.addEventListener("seeking", () => this.clear());
    video.addEventListener("seeked", () => {
      const seed = this.restart;
      if (
        seed &&
        !this.key &&
        Math.abs(seed.time - video.currentTime) < 0.08 &&
        video.readyState >= 2
      ) {
        this.seed(this.capture(video), seed, video.currentTime);
        this.lock = seed.lock;
      }
      this.draw();
    });
    video.addEventListener("error", () => this.clear());
    video.addEventListener("pause", () => this.draw());
    const tick = (now, metadata) => {
      if (video.requestVideoFrameCallback)
        video.requestVideoFrameCallback(tick);
      else requestAnimationFrame(tick);
      if (video.seeking || video.readyState < 2) return;
      const t = metadata?.mediaTime ?? video.currentTime;
      if (t === this.lastFrame) return;
      this.lastFrame = t;
      if (!this.key && !video.paused && this.mode !== "off") this.step(t);
      this.draw(t);
    };
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(tick);
    else requestAnimationFrame(tick);
  }
  freeze() {
    if (this.key) return;
    // Keep only this snap's coordinates for replay. No recording is retained.
    this.restart = {
      time: this.video.currentTime,
      sky: this.sky,
      lock: this.lock,
      boxes: this.tracks
        .filter((p) => !p.hidden && !p.predicted)
        .map((p) => ({
          id: p.id,
          cx: p.x,
          cy: p.y,
          h: p.size,
          upper: p.model.upper,
          strongInk: p.model.strongInk,
        })),
    };
  }
  switch(mode) {
    if (
      this.mode === "off" &&
      mode !== "off" &&
      !this.key &&
      this.video.currentTime - this.at > 0.1
    ) {
      this.clear();
      if (this.video.readyState >= 2 && !this.video.seeking)
        this.rescan(this.capture(this.video), this.video.currentTime);
    }
    if (mode === "all" && this.mode === "all") this.lock = null;
    this.mode = mode;
    this.buttons.forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.mode === mode)),
    );
    this.canvas.style.pointerEvents = mode === "off" ? "none" : "auto";
    document.getElementById("duelEdges").disabled = mode === "off";
    document.getElementById("paths").disabled = mode === "off";
    this.draw();
  }
  load(key) {
    this.key = key;
    this.serial = 0;
    this.lock = null;
    this.restart = null;
    this.sky = false;
    this.clear();
  }
  clear() {
    this.edges.reset();
    this.onFocus?.(null);
    this.scene = null;
    this.pending = null;
    this.lastFrame = null;
    this.lastScan = -Infinity;
    this.at = -Infinity;
    this.pan = null;
    this.tracks = [];
    this.points = [];
    if (!this.key) this.lock = null;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.badge.hidden = true;
    this.next.disabled = true;
  }
  select(point) {
    this.lock = this.lock === point.id ? null : point.id;
    this.draw();
  }
  pick(event) {
    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left,
      y = event.clientY - rect.top;
    const dist = (p) =>
      Math.min(
        Math.hypot(p.sx - x, p.sy - y),
        Math.hypot(p.sx - x, (p.markY ?? p.sy) - y),
      );
    const nearest = this.points.reduce(
      (a, b) => (!a || dist(b) < dist(a) ? b : a),
      null,
    );
    if (nearest && dist(nearest) < Math.max(15, nearest.r + 7)) {
      this.select(nearest);
      return;
    }
    if (this.key || this.video.readyState < 2 || this.video.seeking) return;
    const c = this.capture(this.video),
      { w, h, img } = this.pixels(c);
    this.geometry(w, h);
    const cx = Math.round((x - this.ox) / this.k),
      cy = Math.round((y - this.oy) / this.k);
    if (cx < 14 || cy < 14 || cx >= w - 14 || cy >= h - 14) return;
    if (!this.pan) this.pan = new PanMeter(w, h);
    const time = this.video.currentTime;
    const sky = this.sky;
    const mark = this.start(
      { cx, cy, h: sky ? w / 64 : w * 0.075, upper: cy < h / 2 },
      img,
      time,
      sky,
    );
    if (this.tracks.length >= 22) this.tracks.pop();
    this.tracks.unshift(mark);
    this.at = time;
    this.lock = mark.id;
    this.draw();
  }
  geometry(w, h) {
    this.w = w;
    this.h = h;
    const width = this.canvas.clientWidth,
      height = this.canvas.clientHeight;
    this.k = Math.min(width / w, height / h);
    this.ox = (width - this.k * w) / 2;
    this.oy = (height - this.k * h) / 2;
  }
  pixels(c) {
    const w = c.width,
      h = c.height;
    return { w, h, img: c.getContext("2d").getImageData(0, 0, w, h).data };
  }
  start(b, img, t, sky) {
    const x = Math.round(b.cx),
      y = Math.round(b.cy);
    const Type = sky ? Overhead.Track : FieldTrack;
    const model = new Type(
      img,
      this.w,
      this.h,
      x,
      y,
      t,
      b.h,
      sky ? b.upper : true,
      b.strongInk,
    );
    const id = b.id ?? ++this.serial;
    return {
      id,
      title: "TRACK " + String(id).padStart(2, "0"),
      model,
      size: b.h,
      path: [],
      x,
      y,
      sky,
    };
  }
  seed(c, read, time = this.video.currentTime) {
    if (this.key || this.video.seeking || !read?.boxes?.length) return;
    const { img, w, h } = this.pixels(c);
    const sky = !!read.sky;
    if (!this.pan || this.sky !== sky || this.w !== w || this.h !== h) {
      this.pan = new PanMeter(w, h);
      this.pan.read(img, time);
      this.tracks = [];
    }
    this.sky = sky;
    this.geometry(w, h);
    for (const box of read.boxes) {
      if (this.tracks.length >= 22) break;
      if (
        this.tracks.some(
          (p) =>
            Math.hypot(p.x - box.cx, p.y - box.cy) <
            Math.max(8, box.h * (sky ? 0.65 : 0.3)),
        )
      )
        continue;
      this.tracks.push(this.start(box, img, time, sky));
    }
    this.lastScan = time;
    this.at = time;
    if (!this.pending) {
      this.scene = this.signature(img);
      this.draw();
    }
  }
  // Retry a sparse or lost view with an independent scan. Advance the new
  // detections through buffered frames before they can appear on screen.
  async rescan(c, time) {
    if (this.pending) return;
    const job = (this.pending = { buffer: [] });
    this.lastScan = time;
    try {
      const read = await this.analyze(c, false);
      if (
        job !== this.pending ||
        this.key ||
        !read?.boxes?.length ||
        this.video.currentTime - time > 0.5 ||
        this.video.seeking
      )
        return;
      const existing = this.tracks;
      const now = this.at;
      this.tracks = [];
      this.pan = null;
      this.seed(c, read, time);
      for (const frame of job.buffer) this.follow(frame.img, frame.t);
      const added = this.tracks;
      this.tracks = existing.filter((p) => !!p.sky === this.sky);
      for (const p of this.tracks) {
        p.path = [];
        p.trail = [];
        p.model.pan = null;
      }
      for (const p of added) {
        if (this.tracks.length === 22) break;
        if (
          !this.tracks.some(
            (q) =>
              Math.hypot(q.x - p.x, q.y - p.y) <
              Math.max(11, p.size * (p.sky ? 1 : 0.35)),
          )
        )
          this.tracks.push(p);
      }
      this.at = now;
      this.draw();
    } catch {
      /* A manual mark still works without the detector. */
    } finally {
      if (this.pending === job) this.pending = null;
    }
  }
  signature(img) {
    // Sample green luminance on a sparse grid. Catch cuts to black, graphics
    // or a very different camera view without retaining decoded video.
    const luma = new Uint8Array(Math.ceil(img.length / 1428));
    for (let i = 0, j = 0; i < img.length; i += 1428) luma[j++] = img[i + 1];
    return luma;
  }
  step(t) {
    if (t - this.at < 0.028 && t >= this.at - 0.03) return;
    if (t < this.at - 0.03 || (t - this.at > 0.45 && this.tracks.length))
      this.clear();
    const c = this.capture(this.video);
    const { img } = this.pixels(c);
    const next = this.signature(img);
    if (this.scene && this.scene.length === next.length) {
      let diff = 0;
      for (let i = 0; i < next.length; i++)
        diff += Math.min(80, Math.abs(next[i] - this.scene[i]));
      // An abrupt background change invalidates every old identity, including
      // work still in the detector. Never carry a name across camera angles.
      if (diff > next.length * 44) this.clear();
    }
    this.scene = next;
    if (this.pending && this.pending.buffer.length < 12)
      this.pending.buffer.push({ img, t });
    this.follow(img, t);
    if (!this.sky && this.onNumber) {
      const choices = this.tracks.filter(
        (p) =>
          !p.predicted &&
          !p.hidden &&
          p.size >= 91 &&
          !p.number &&
          p.manualNumber === undefined &&
          t - (p.checked ?? -1) >= 0.24 &&
          !this.tracks.some(
            (a) => a !== p && Math.hypot(a.x - p.x, a.y - p.y) < p.size * 0.44,
          ),
      );
      choices.sort((a, b) =>
        a.id === this.lock
          ? -1
          : b.id === this.lock
            ? 1
            : (a.checked ?? -1) - (b.checked ?? -1),
      );
      if (choices.length) this.onNumber(choices[0], c, t);
    }
    this.at = t;
    if (this.tracks.length < 8 && t - this.lastScan > 1.15) this.rescan(c, t);
  }
  follow(img, t) {
    if (!this.pan || !this.tracks.length) return;
    const shift = this.sky ? { x: 0, y: 0, segment: 0 } : this.pan.read(img, t),
      peers = [];
    const overhead = this.sky
      ? Overhead.follow(
          this.tracks.map((p) => p.model),
          img,
          t,
        )
      : null;
    this.tracks = this.tracks.filter((p) => {
      const m = p.model;
      if (!overhead && t <= m.lastSeen + 0.001) return true;
      let q = overhead ? overhead.get(m) : m.step(img, t, peers, shift);
      if (q?.lost) return false;
      if (!q) {
        p.hidden = true;
        return true;
      }
      if (!overhead) q = FilmIdentity.adjust(q, p, img, this.w, this.h);
      p.hidden = false;
      if (!q.predicted) peers.push(m);
      p.x = q.x;
      p.y = q.y;
      p.predicted = !!q.predicted;
      if (q.segmentStart || p.predicted || p.segment !== shift.segment)
        p.path = [];
      p.segment = shift.segment;
      if (!p.predicted) p.path.push({ x: q.x - shift.x, y: q.y - shift.y, t });
      p.path = p.path.filter((v) => t - v.t < 1.05);
      p.trail = p.path.map((v) => [v.x + shift.x, v.y + shift.y]);
      return true;
    });
  }
  guided(reel, t) {
    const idx = Math.min(
      reel.frames.length - 1,
      Math.max(0, Math.round(t * 30)),
    );
    const frame = reel.frames[idx],
      out = [];
    reel.targets.forEach(([name, size], id) => {
      const position = frame[id + 3];
      if (!position) return;
      const [x, y, status] = position;
      const trail = [];
      for (let i = idx; i >= Math.max(0, idx - 33); i--) {
        const prev = reel.frames[i],
          q = prev[id + 3];
        if (!q || prev[2] !== frame[2] || q[2] === 1) break;
        trail.unshift([q[0] + frame[0] - prev[0], q[1] + frame[1] - prev[1]]);
        if (q[2] === 2) break;
      }
      out.push({
        id,
        title: name.includes(" ")
          ? name
          : name + "  /  " + String(id + 1).padStart(2, "0"),
        x,
        y,
        size,
        trail,
        predicted: status === 1,
      });
    });
    return out;
  }
  draw(t = this.video.currentTime) {
    const { canvas, ctx, video } = this;
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(2, Math.max(1.5, window.devicePixelRatio));
    if (
      canvas.width !== Math.round(width * ratio) ||
      canvas.height !== Math.round(height * ratio)
    ) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (this.mode === "off" || video.readyState < 2 || video.seeking) {
      this.onFocus?.(null);
      this.badge.hidden = true;
      this.next.disabled = true;
      return;
    }
    if (this.boundaries && video.videoWidth) {
      const scale = Math.min(
        width / video.videoWidth,
        height / video.videoHeight,
      );
      const w = video.videoWidth * scale,
        h = video.videoHeight * scale;
      this.edges.draw(ctx, video, t, (width - w) / 2, (height - h) / 2, w, h);
    }
    const reel = this.reels?.[this.key];
    if (reel) this.geometry(reel.w, reel.h);
    else if (this.w) this.geometry(this.w, this.h);
    const points = (this.points = reel
      ? this.guided(reel, t)
      : this.tracks.filter((p) => !p.hidden));
    const active = points.filter((p) => !p.predicted);
    const featured = this.key === "buffalo" && t >= 3.4 ? 1 : 0;
    const selected =
      this.lock != null
        ? points.find((p) => p.id === this.lock)
        : (active.find((p) => p.id === featured) ?? active[0]);
    this.focus = selected?.id;
    this.onFocus?.(selected);
    this.next.disabled = !points.length;
    const status =
      this.lock != null && !selected
        ? "Track lost"
        : !points.length
          ? this.key && this.unavailable
            ? "Tracks unavailable"
            : this.pending
              ? "Scanning…"
              : ""
          : this.mode === "solo"
            ? selected?.predicted
              ? "Estimated"
              : "Solo"
            : active.length + " tracked";
    this.badge.hidden = !status;
    if (this.badge.textContent !== status) this.badge.textContent = status;
    const description = selected
      ? "Following " +
        selected.title +
        (selected.predicted ? " (estimated)" : "") +
        ". Tap a marker to change focus."
      : "Tap a marker to focus.";
    if (this.canvas.getAttribute("aria-label") !== description)
      this.canvas.setAttribute("aria-label", description);
    const small = width < 500;
    for (const p of points) {
      p.sx = this.ox + p.x * this.k;
      p.sy = this.oy + p.y * this.k;
      p.r = Math.max(
        small ? 6 : 8,
        Math.min(19, p.size * this.k * (p.sky ? 0.9 : 0.19)),
      );
    }
    const visible =
      this.mode === "solo" ? (selected ? [selected] : []) : points;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    if (this.trails) for (const p of visible) this.trail(p, p === selected);
    for (const p of visible) if (p !== selected) this.marker(p, small);
    if (selected) this.focusTag(selected, small, width, height);
  }
  line(color, width) {
    const c = this.ctx;
    c.strokeStyle = "rgba(0,14,19,.78)";
    c.lineWidth = width + 2;
    c.stroke();
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  trail(p, focus) {
    if (!p.trail || p.trail.length < 3 || p.predicted) return;
    const c = this.ctx,
      path = p.trail;
    c.save();
    const first = path[0],
      last = path.at(-1);
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) * this.k < 5) {
      c.restore();
      return;
    }
    const sx = (a) => this.ox + a[0] * this.k,
      sy = (a) => this.oy + a[1] * this.k;
    const gradient = c.createLinearGradient(
      sx(first),
      sy(first),
      sx(last),
      sy(last),
    );
    gradient.addColorStop(0, focus ? "#dbff5600" : "#75efff00");
    gradient.addColorStop(0.85, focus ? "#dbff56" : "#75efff");
    c.beginPath();
    c.moveTo(sx(first), sy(first));
    for (let i = 1; i < path.length - 1; i++) {
      const a = path[i],
        b = path[i + 1];
      c.quadraticCurveTo(
        sx(a),
        sy(a),
        (sx(a) + sx(b)) / 2,
        (sy(a) + sy(b)) / 2,
      );
    }
    c.lineTo(sx(last), sy(last));
    c.globalAlpha = focus ? 0.4 : 0.2;
    c.strokeStyle = "#031012";
    c.lineWidth = focus ? 5 : 3;
    c.stroke();
    c.globalAlpha = focus ? 1 : 0.83;
    c.strokeStyle = gradient;
    c.lineWidth = focus ? 2.8 : 1.65;
    c.stroke();
    c.restore();
  }
  marker(p, small) {
    const c = this.ctx,
      r = small ? 3.1 : 4;
    p.markY = p.sy - (p.sky ? 0 : p.r * 0.75 + r + 2);
    c.save();
    c.translate(p.sx, p.markY);
    c.beginPath();
    if (p.predicted) c.setLineDash([2, 3]);
    if (p.sky) c.arc(0, 0, p.r * 0.86, 0, Math.PI * 2);
    else {
      c.moveTo(-r, -r * 0.5);
      c.lineTo(0, r * 0.45);
      c.lineTo(r, -r * 0.5);
    }
    this.line(p.predicted ? "#ffb25f" : "#75efff", small ? 1.65 : 2.1);
    c.restore();
  }
  focusTag(p, small, width, height) {
    const c = this.ctx,
      color = p.predicted ? "#ffb25f" : "#dbff56";
    const { sx: x, sy: y, r } = p;
    c.save();
    if (p.predicted) c.setLineDash([3, 4]);
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * 0.5 * i;
      c.moveTo(x + r * Math.cos(a - 0.56), y + r * Math.sin(a - 0.56));
      c.arc(x, y, r, a - 0.56, a + 0.56);
    }
    this.line(color, small ? 1.8 : 2.4);
    const label = p.title + (p.predicted ? " ?" : "");
    c.font = "bold " + (small ? 10 : 12) + "px ui-monospace,Menlo,monospace";
    const tw = Math.ceil(c.measureText(label).width) + 19,
      th = small ? 20 : 25;
    const right =
      x + tw + 35 < width &&
      !(this.key === "buffalo" && p.id === 1 && x > tw + 35);
    const up = y > th + r + (small ? 27 : 48);
    const dir = up ? -1 : 1;
    const tipX = Math.max(
      5,
      Math.min(width - 5, x + (right ? 1 : -1) * (small ? 16 : 29)),
    );
    const top = Math.max(
      5,
      Math.min(
        height - th - 5,
        y + dir * (r + (small ? 22 : 43)) - (up ? th : 0),
      ),
    );
    const left = Math.max(
      4,
      Math.min(width - tw - 4, tipX - (right ? 5 : tw - 5)),
    );
    const edgeY = top + (up ? th : 0);
    c.beginPath();
    c.moveTo(x, y + dir * (r + 2));
    c.lineTo(x, edgeY - dir * Math.abs(tipX - x));
    c.lineTo(tipX, edgeY);
    this.line(color, 1.25);
    c.setLineDash([]);
    c.fillStyle = "#041316ed";
    c.beginPath();
    c.roundRect(left, top, tw, th, 3);
    c.fill();
    c.fillStyle = color;
    c.fillRect(left, top + 2, 3, th - 4);
    c.textBaseline = "middle";
    c.fillText(label, left + 11, top + th * 0.5 + 1);
    c.restore();
  }
}
