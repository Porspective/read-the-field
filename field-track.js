"use strict";
// A short-term appearance model for broadcast film. Favor the upper jersey on wide
// views and the helmet in close shots. Keep the first appearance
// separate so a temporary overlap cannot teach the model a new identity.
class FieldTrack {
  constructor(img, w, h, x, y, t, size, broadcast = false) {
    this.broadcast = broadcast;
    this.w = w;
    this.h = h;
    this.x = x;
    this.y = y;
    this.time = this.lastSeen = t;
    this.vx = this.vy = this.gap = 0;
    // Bright helmets tolerate a tight stencil. On lower-contrast helmets,
    // move the stencil toward the jersey and let shoulder texture set its size.
    let light = 0,
      shoulder = 0;
    for (let v = -4; v <= 4; v++)
      for (let u = -4; u <= 4; u++) {
        const k = ((y + v) * w + x + u) * 4;
        light += img[k + 1] / 81;
        shoulder +=
          (img[k + 1 + Math.round((size || w * 0.085) * 0.22) * w * 4] || 0) /
          81;
      }
    const pale = light > 185,
      broad = shoulder > 95 && (size || 0) < 125;
    this.radius = Math.min(
      19,
      x,
      y,
      w - 1 - x,
      h - 1 - y,
      Math.max(6, Math.round((size || w * 0.085) * (broad ? 0.11 : 0.1))),
    );

    const close = this.radius > 12;
    const offset = broadcast || close ? 0 : pale ? 0.3 : broad ? 0.6 : 0.87;
    const offsets = [],
      weights = [];
    let total = 0;
    const add = (i, j, weight) => {
      const u = Math.round(i * this.radius),
        v = Math.round(j * this.radius);
      if (y + v >= h) return;
      offsets.push((v * w + u) * 4);
      weights.push(weight);
      total += weight;
    };
    for (let i = -4; i <= 4; i++)
      for (let j = -4; j <= 4; j++) {
        add(i / 4, j / 4 + offset, broadcast ? 1.1 : close ? 2 : 0.68);
      }
    for (let i = -4; i <= 4; i++)
      for (let j = -4; j <= 4; j++)
        add(
          i / 4,
          2.25 + offset + j / 4,
          close && !broadcast ? 0.31 : 1.6 - Math.min(1, (i * i + j * j) / 20),
        );
    this.off = new Int32Array(offsets);
    this.weights = Float32Array.from(weights, (v) => v / total);
    this.seed = this.patch(img, x, y);
    this.ref = this.seed.slice();
    this.prev = this.seed.slice();
    this.strength = this.contrast(this.seed);
    // Keep a small, immutable sample near the center of the helmet. Large
    // jersey patches drift as a player turns or crosses a field marking.
    if (broadcast) {
      const luma = [30, 31, 32, 39, 40, 41, 48, 49, 50]
        .map(
          (j) =>
            (this.seed[3 * j] +
              this.seed[3 * j + 1] * 2 +
              this.seed[3 * j + 2]) *
            0.25,
        )
        .sort((a, b) => a - b);
      this.cap = luma[4];
    }
  }
  patch(img, x, y) {
    const data = new Uint8Array(this.off.length * 3);
    for (let i = 0; i < this.off.length; i++) {
      const at = (y * this.w + x) * 4 + this.off[i];
      data[3 * i] = img[at];
      data[3 * i + 1] = img[at + 1];
      data[3 * i + 2] = img[at + 2];
    }
    return data;
  }
  contrast(data) {
    let v = 0,
      s = 0;
    for (let i = 0; i < this.weights.length; i++) {
      const b = (data[3 * i] + 2 * data[3 * i + 1] + data[3 * i + 2]) / 4;
      v += this.weights[i] * b * b;
      s += this.weights[i] * b;
    }
    return Math.sqrt(Math.max(0, v - s * s));
  }
  step(img, t, peers = [], pan) {
    const elapsed = t - this.lastSeen;
    if (elapsed <= 0.001) return null;
    if (elapsed > 0.48) return { lost: true };
    this.lastSeen = t;
    const dt = (t - this.time) * 30,
      r = this.radius;
    const shift =
      pan?.votes &&
      this.pan &&
      pan.id === this.pan.id &&
      pan.segment === this.pan.segment;
    const dx = shift ? pan.x - this.pan.x : 0,
      dy = shift ? pan.y - this.pan.y : 0;
    const px = this.x + this.vx * dt + dx,
      py = this.y + this.vy * dt + dy;
    const { off, weights, seed, ref, prev, w, h } = this;
    const patch = this.patch(img, this.x, this.y);
    if (!this.gap && patch.every((v, k) => v === prev[k])) {
      this.time = t;
      this.pan = pan;
      this.error = 0;
      return { x: this.x, y: this.y, t, error: 0 };
    }
    let best = Infinity,
      x,
      y,
      error;
    const speed = Math.hypot(this.vx, this.vy);
    const bias =
      ((this.broadcast ? 0.056 : r > 12 && dt > 1.5 ? 0.045 : 0.085) /
        Math.max(1, dt)) *
      Math.min(1, 10 / r);
    const search = (cx, cy, radius, step) => {
      for (let b = cy - radius; b <= cy + radius; b += step)
        for (let a = cx - radius; a <= cx + radius; a += step) {
          if (a < r || b < r || a >= w - r || b >= h - r) continue;
          if (!this.broadcast && this.gap && shift && speed > 2.5 && dt <= 10) {
            const projection =
              ((a - this.x - dx) * this.vx + (b - this.y - dy) * this.vy) /
              speed;
            if (projection < speed * dt * 0.65) continue;
          }
          let spatial = bias * ((a - px) ** 2 + (b - py) ** 2);
          // Give the strongest existing track first claim during a crossing.
          for (const other of peers) {
            const gap = 0.78 * Math.min(r, other.radius || 8);
            const sq = (a - other.x) ** 2 + (b - other.y) ** 2;
            if (sq < gap * gap) spatial += 30 * (1 - sq / (gap * gap));
          }
          if (spatial >= best) continue;
          let cost = 0;
          const center = (b * w + a) * 4;
          if (this.broadcast) {
            let brightness = 0,
              turf = 0;
            const spread = Math.max(2, r >> 1) * 4;
            for (const offset of [
              0,
              spread,
              -spread,
              spread * w,
              -spread * w,
            ]) {
              const j = center + offset,
                R = img[j],
                G = img[j + 1],
                B = img[j + 2];
              brightness += (R + 2 * G + B) / 20;
              if (G > R * 0.94 && G > B + 18 && R > B && G > 62 && G < 177)
                turf++;
            }
            cost += turf * 4.5;
            if (this.cap > 164) cost += Math.max(0, 154 - brightness) * 0.34;
            if (this.cap < 83) cost += Math.max(0, brightness - 110) * 0.31;
            if (cost + spatial >= best) continue;
          }
          for (let i = 0; i < off.length; i += step === 1 ? 1 : 3) {
            const at = center + off[i],
              j = i * 3;
            let value = 0;
            for (let c = 0; c < 3; c++) {
              const v = img[at + c] ?? 0;
              value +=
                (this.gap ? 0.22 : 0.73) * Math.abs(v - prev[j + c]) +
                (this.gap ? 0.46 : 0.17) * Math.abs(v - ref[j + c]) +
                (this.gap ? 0.32 : 0.1) * Math.abs(v - seed[j + c]);
            }
            cost += (step === 1 ? 1 : 3) * weights[i] * Math.min(value / 3, 98);
            if (cost + spatial >= best) break;
          }
          if (cost + spatial < best) {
            best = cost + spatial;
            x = a;
            y = b;
            error = cost;
          }
        }
    };
    // Score a third of the stencil on a coarse grid first, then every
    // sample within one grid step of the best candidate.
    const stride = r >= 13 ? 3 : 2;
    const range =
      stride *
      Math.ceil(
        Math.min(
          56,
          (this.broadcast ? r * 0.9 + 10 : r * 0.68 + 7) +
            Math.max(0, dt - 1) * 5,
        ) / stride,
      );
    search(Math.round(px), Math.round(py), range, stride);
    if (x !== undefined) {
      best = Infinity;
      search(x, y, stride, 1);
    }
    const q = x === undefined ? null : this.patch(img, x, y);
    const strength = q ? this.contrast(q) : 0;
    // A moving target can vanish behind a static object. If the best
    // patch abruptly sticks to the background as appearance worsens,
    // coast for a few frames without updating the reference.

    const along =
      ((x - this.x - dx) * this.vx + (y - this.y - dy) * this.vy) /
      Math.max(0.1, speed * dt);
    const blocked =
      !this.broadcast &&
      shift &&
      speed > 2.5 &&
      dt <= 10 &&
      along < speed * 0.48 &&
      (this.gap > 0 ||
        error > Math.min(32, Math.max(19, this.strength * 0.68)));
    const overlap =
      q &&
      peers.some(
        (m) => Math.hypot(x - m.x, y - m.y) < 0.76 * Math.min(r, m.radius || 8),
      );
    if (
      !q ||
      blocked ||
      overlap ||
      error >
        (!this.broadcast && this.gap && speed > 2.5
          ? Math.min(43, Math.max(31, this.strength * 0.85))
          : this.broadcast
            ? 66
            : 51) ||
      strength < Math.min(18, this.strength * 0.35)
    ) {
      this.gap++;
      if (dt > 17 || px < r || px >= w - r || py < r || py >= h - r)
        return { lost: true };
      return {
        x: Math.round(px),
        y: Math.round(py),
        t,
        predicted: true,
        error: null,
      };
    }
    const recovered = this.gap > 0;
    this.gap = 0;
    this.error = error;
    const alpha = 0.55;
    this.vx = (1 - alpha) * this.vx + (alpha * (x - this.x - dx)) / dt;
    this.vy = (1 - alpha) * this.vy + (alpha * (y - this.y - dy)) / dt;
    this.x = x;
    this.y = y;
    this.time = t;
    this.pan = pan;
    this.prev = q;
    // An overlap can be sharp and still show a different jersey. Never
    // bake that first crossing or an unconfirmed return into long-term color.
    if (
      !recovered &&
      error < 38 &&
      !peers.some((m) => Math.hypot(x - m.x, y - m.y) < 2.5 * r)
    )
      for (let i = 0; i < ref.length; i++)
        ref[i] = Math.round(0.82 * ref[i] + 0.18 * q[i]);
    return { x, y, t, error, recovered, manual: false };
  }
}
if (typeof module !== "undefined") module.exports = FieldTrack;
