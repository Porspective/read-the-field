"use strict";
// Every measurement is in thousandths of the frame. Track tokens change
// whenever the detector starts a new path, including after a camera cut.
const GameEngine = (() => {
  const median = (a) =>
    a.slice().sort((a, b) => a - b)[Math.floor(a.length / 2)] ?? 0;
  const round = (t) => Math.round(t * 100) / 100;
  function overhead(boxes, w, h) {
    if (boxes.length < 16) return false;
    const up = boxes.filter((b) => b.upper),
      down = boxes.filter((b) => !b.upper);
    const spread = (g) =>
      (Math.max(...g.map((p) => p.cx)) - Math.min(...g.map((p) => p.cx))) / w;
    const gap =
      Math.min(...down.map((p) => p.cy)) - Math.max(...up.map((p) => p.cy));
    return (
      up.length >= 7 &&
      down.length >= 7 &&
      spread(up) > 0.28 &&
      spread(down) > 0.28 &&
      gap > h * 0.026 &&
      gap < h * 0.15 &&
      boxes.filter((p) => p.cy > h * 0.22 && p.cy < h * 0.78).length >=
        boxes.length * 0.7
    );
  }
  function motion(a, b) {
    const old = new Map(a.points.map((p) => [p.id, p]));
    const v = [];
    for (const q of b.points) {
      const p = old.get(q.id);
      if (p) v.push([q.x - p.x, q.y - p.y]);
    }
    const dx = median(v.map((p) => p[0])),
      dy = median(v.map((p) => p[1]));
    // Remove common camera translation before looking for a coordinated burst.
    const speeds = v.map(
      ([x, y]) => Math.hypot(x - dx, (y - dy) * 0.56) / (b.t - a.t),
    );
    const gate = b.sky ? 29 : 38;
    return {
      count: v.length,
      fast: speeds.filter((s) => s > gate).length,
      median: median(speeds),
    };
  }
  function similarity(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    let total = 0,
      changed = 0;
    for (let i = 0; i < a.length; i++) {
      const d = Math.abs(a.charCodeAt(i) - b.charCodeAt(i));
      total += d;
      if (d > 3) changed++;
    }
    return total / a.length < 0.62 && changed < a.length * 0.05;
  }
  function replayFrames(a, b) {
    // Slide one sequence over the other to tolerate a late detection.
    for (let shift = -2; shift <= 2; shift++) {
      const pairs = a.map((p, i) => [p, b[i + shift]]).filter(([, p]) => p);
      if (
        pairs.length >= 4 &&
        pairs.filter(([p, q]) => similarity(p, q)).length >=
          Math.ceil(pairs.length * 0.75)
      )
        return true;
    }
    return false;
  }
  function formation(frame) {
    const side = frame.points.filter((p) => p.side === 1);
    if (!frame.sky || side.length < 6)
      return frame.gun === 1 ? "Shotgun look" : "Wide view";
    const line = median(side.map((p) => p.y));
    const mid = median(side.map((p) => p.x));
    const interior = side.filter((p) => Math.abs(p.x - mid) < 72);
    const behind = interior
      .filter((p) => p.y > line + 14)
      .sort((a, b) => a.y - b.y);
    if (!behind.length) return "Overhead";
    return behind[0].y - line > 62 ? "Shotgun look" : "Tight backfield";
  }
  function estimate(row) {
    if (!row.sky || row.paths.length < 7) return "Unknown";
    const starts = row.paths.filter((p) => p.side === 1);
    if (starts.length < 7) return "Unknown";
    const cy = median(starts.map((p) => p.xy[0][2]));
    const cx = median(starts.map((p) => p.xy[0][1]));
    const backs = starts.filter(
      (p) => Math.abs(p.xy[0][1] - cx) < 110 && p.xy[0][2] > cy + 22,
    );
    const line = starts.filter(
      (p) => Math.abs(p.xy[0][1] - cx) < 125 && Math.abs(p.xy[0][2] - cy) < 26,
    );
    if (!backs.length || line.length < 3) return "Unknown";
    const at = (p, t) => p.xy.findLast((q) => q[0] <= t && q[0] > t - 0.45);
    const gain = (p, t) => {
      const q = at(p, t);
      return q ? p.xy[0][2] - q[2] : null;
    };
    const t = Math.min(2.4, row.end - row.start);
    if (t < 1.35) return "Unknown";
    const shifts = line.map((p) => gain(p, t)).filter(Number.isFinite);
    if (shifts.length < 3) return "Unknown";
    const base = median(shifts);
    const depth = backs
      .map((p) => gain(p, t))
      .filter(Number.isFinite)
      .map((z) => z - base);
    const releases = starts.filter((p) => {
      const z = gain(p, t);
      return z != null && z - base > 105;
    }).length;
    // A back closing a large gap to the line while another stays deep
    // is stronger evidence of a handoff than route count alone.
    if (depth.some((d) => d > 70) && backs.length >= 2) return "Run";
    if (depth.some((d) => d > 45) && releases < 3) return "Run";
    if (
      depth.some((d) => d < -32) &&
      releases >= 2 &&
      !depth.some((d) => d > 32)
    )
      return "Dropback";
    return "Unknown";
  }
  function forecast(frame, rows) {
    const look = formation(frame),
      read = frame.read;
    // 2023 regulation run/dropback archive. Use a broad baseline when
    // neither down nor alignment is available. Never assign a team by color.
    const byLook =
      look === "Shotgun look"
        ? 18630 / 25475
        : look === "Tight backfield"
          ? 2998 / 9816
          : 21628 / 35291;
    const base = read?.p ?? byLook;
    const history = rows.filter(
      (r) =>
        r.end < frame.t &&
        r.outcome !== "Unknown" &&
        r.look === look &&
        (read?.team ? r.team === read.team : !r.team) &&
        (!read?.down || r.down === read.down),
    );
    const weight = history.reduce(
      (n, r) => n + (r.source === "Game log" ? 1 : 0.35),
      0,
    );
    const pass = history.reduce(
      (n, r) =>
        n +
        (r.outcome === "Dropback" ? (r.source === "Game log" ? 1 : 0.35) : 0),
      0,
    );
    const p = (base * 8 + pass) / (8 + weight);
    return {
      look,
      p,
      call: p >= 0.5 ? "Dropback" : "Run",
      basis:
        read?.basis ||
        (byLook === 21628 / 35291
          ? "2023 NFL baseline"
          : "2023 NFL alignment estimate"),
      prior: history.length,
      context: read?.label || "",
      down: read?.down || 0,
      team: read?.team || "",
      idx: read?.idx ?? null,
      asOf: frame.t,
    };
  }
  class Session {
    constructor(rows = []) {
      this.rows = rows;
      this.duplicates = 0;
      this.reset();
    }
    reset() {
      this.last = null;
      this.set = null;
      this.burst = null;
      this.active = null;
      this.quiet = null;
      this.next = null;
    }
    close(time, reason, lookup) {
      const play = this.active;
      this.reset();
      if (!play || time - play.start < 0.75) return;
      play.end = round(time);
      play.reason = reason;
      const known = play.idx != null && lookup?.(play.idx);
      play.outcome = known?.kind || estimate(play);
      play.source = known
        ? "Game log"
        : play.outcome === "Unknown"
          ? "Unresolved"
          : "Motion estimate";
      play.detail = known?.detail || "";
      const sameTime = this.rows.find(
        (r) => Math.abs(r.start - play.start) < 1.2,
      );
      if (sameTime) return;
      // Replays must match either a unique archive entry or multiple frames.
      const replay = this.rows.some(
        (r) =>
          (play.idx != null && r.idx === play.idx) ||
          (play.sky === r.sky && replayFrames(play.prints, r.prints)),
      );
      if (replay) {
        this.duplicates++;
        return;
      }
      this.rows.push(play);
      this.rows.sort((a, b) => a.start - b.start);
      return play;
    }
    add(frame) {
      const r = this.active;
      const elapsed = round(frame.t - r.start);
      if (
        r.prints.length < 8 &&
        elapsed >= r.prints.length * 0.17 &&
        frame.print
      )
        r.prints.push(frame.print);
      for (const p of frame.points) {
        const path = r.paths.find((q) => q.id === p.id);
        if (!path) continue;
        if (p.number) path.number = p.number;
        if (elapsed - path.xy.at(-1)[0] >= 0.15)
          path.xy.push([elapsed, p.x, p.y]);
      }
    }
    sample(frame, lookup) {
      const { t, points } = frame;
      if (this.last && (t <= this.last.t || t - this.last.t > 1.2))
        this.reset();
      const prev = this.last;
      this.last = frame;
      if (!prev) return;
      const { count, fast, median: speed } = motion(prev, frame);
      const min = frame.sky ? 10 : 5;
      const stable =
        count >= min &&
        fast <= Math.max(2, count * 0.26) &&
        speed < (frame.sky ? 18 : 24);
      const burst =
        count >= min && fast >= Math.max(3, count * (frame.sky ? 0.39 : 0.29));
      if (this.active) {
        this.add(frame);
        const age = t - this.active.start;
        if (!stable && points.length >= 4) this.quiet = null;
        else this.quiet ??= t;
        if (
          age > 18 ||
          (this.quiet != null && t - this.quiet >= 1.2 && age >= 3.5)
        )
          return this.close(
            age > 18 ? t : Math.max(this.quiet, this.active.start + 1.8),
            age > 18 ? "Time limit" : "Movement settled",
            lookup,
          );
        return;
      }
      if (stable) {
        this.set ??= prev;
        this.burst = null;
        if (t - this.set.t >= 0.34) this.next = forecast(frame, this.rows);
      } else if (this.next && burst) {
        if (!this.burst) {
          this.burst = frame;
          return;
        }
        const start = this.burst;
        this.active = {
          ...this.next,
          start: round(start.t),
          sky: start.sky,
          players: start.points.length,
          prints: [],
          paths: start.points.map((p) => ({
            id: p.id,
            side: p.side,
            number: p.number || "",
            xy: [[0, p.x, p.y]],
          })),
        };
        this.add(start);
        this.add(frame);
        this.next = null;
        this.set = this.burst = null;
      } else {
        this.burst = null;
        if (!this.next || t - this.next.asOf > 0.8) {
          this.set = null;
          this.next = null;
        }
      }
    }
  }
  return { Session, overhead, motion, forecast, formation };
})();
if (typeof module !== "undefined") module.exports = GameEngine;
