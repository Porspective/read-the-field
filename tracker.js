"use strict";
// Track one selected feature. Coordinates are always in analysis-frame pixels.
class FeatureTrack {
  constructor(image, w, h, x, y, t) {
    this.w = w;
    this.h = h;
    this.x = x;
    this.y = y;
    this.time = t;
    this.vx = 0;
    this.vy = 0;
    this.samples = [];
    this.weight = 0;
    for (let j = -10; j <= 10; j += 2)
      for (let i = -10; i <= 10; i += 2) {
        let weight = 1 + 7 * Math.exp(-(i * i + j * j) / 32);
        this.samples.push({ offset: 4 * (j * w + i), weight, i, j });
        this.weight += 3 * weight;
      }
    this.seed = this.patch(image, x, y);
    this.ref = this.seed.slice();
    this.weak = 0;
    this.previous = this.seed;
    this.lastSeen = t;
  }
  patch(image, x, y) {
    const values = [];
    for (const { i, j } of this.samples) {
      const ix = Math.max(0, Math.min(this.w - 1, x + i)),
        iy = Math.max(0, Math.min(this.h - 1, y + j));
      const p = (this.w * iy + ix) * 4;
      values.push(image[p], image[p + 1], image[p + 2]);
    }
    return values;
  }
  step(img, t) {
    const dt = (t - this.time) * 30;
    if (t <= this.lastSeen + 0.001) return null;
    if (t - this.lastSeen > 7 / 30) return { lost: true };
    this.lastSeen = t;
    // A shared tab can repeat a frame while the source is decoding.
    // Preserve velocity and measure elapsed motion from the last new picture.
    const patch = this.patch(img, this.x, this.y);
    if (patch.every((v, k) => v === this.previous[k])) {
      this.time = Math.max(this.time, t - 1 / 15);
      return { t, x: this.x, y: this.y, error: this.error || 0, manual: false };
    }

    const px = Math.round(this.x + this.vx * dt),
      py = Math.round(this.y + this.vy * dt);
    const radius = Math.min(30, 15 + Math.ceil(Math.max(0, dt - 1) * 5));
    let best = Infinity,
      x,
      y,
      error;
    const search = (cx, cy, r, stride) => {
      for (
        let b = Math.max(cy - r, 10);
        b <= Math.min(cy + r, this.h - 11);
        b += stride
      )
        for (
          let a = Math.max(cx - r, 10);
          a <= Math.min(cx + r, this.w - 11);
          a += stride
        ) {
          const index = (b * this.w + a) * 4;
          let cost = 0,
            k = 0;
          for (const { offset, weight } of this.samples) {
            let n = index + offset;
            for (let c = 0; c < 3; c++, k++) {
              const v = img[n + c];
              cost +=
                weight *
                (0.57 * Math.abs(v - this.ref[k]) +
                  0.43 * Math.abs(v - this.seed[k]));
            }
          }
          const value = cost / this.weight,
            score =
              value +
              (0.18 * ((a - px) ** 2 + (b - py) ** 2)) / Math.max(1, dt * dt);
          if (score < best) {
            best = score;
            x = a;
            y = b;
            error = value;
          }
        }
    };
    search(px, py, radius, 2);
    if (x !== undefined) search(x, y, 2, 1);
    if (x === undefined || error > 63) return { lost: true };
    this.weak = error > 45 ? this.weak + 1 : 0;
    if (this.weak > 3) return { lost: true };
    const alpha = Math.min(0.52, 0.44 * dt);
    this.vx = (1 - alpha) * this.vx + (alpha * (x - this.x)) / dt;
    this.vy = (1 - alpha) * this.vy + (alpha * (y - this.y)) / dt;
    this.time = t;
    this.x = x;
    this.y = y;
    const p = this.patch(img, x, y);
    this.previous = p;
    this.error = error;
    if (!this.weak) this.ref = this.ref.map((v, k) => v * 0.66 + p[k] * 0.34);
    return { t, x, y, error, manual: false };
  }
}
if (typeof module !== "undefined") module.exports = FeatureTrack;
