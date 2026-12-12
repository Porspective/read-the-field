"use strict";
// Track one selected feature. Coordinates are always in analysis-frame pixels.
class FeatureTrack {
  constructor(image, w, h, x, y, t, small = false) {
    this.small = small;
    this.w = w;
    this.h = h;
    this.x = x;
    this.y = y;
    this.time = t;
    this.vx = 0;
    this.vy = 0;
    this.samples = [];
    this.weight = 0;
    for (let j = small ? -6 : -10; j <= (small ? 6 : 10); j += small ? 1 : 2)
      for (
        let i = small ? -6 : -10;
        i <= (small ? 6 : 10);
        i += small ? 1 : 2
      ) {
        let weight = 1 + 7 * Math.exp(-(i * i + j * j) / (small ? 12 : 32));
        this.samples.push({ offset: 4 * (j * w + i), weight, i, j });
        this.weight += 3 * weight;
      }
    this.seed = this.patch(image, x, y);
    this.ref = this.seed.slice();
    this.weak = 0;
    this.previous = this.seed;
    this.lastSeen = t;
    this.identity = this.signature(image, x, y);
    this.identity.dark = this.identity.lum < 55 && this.identity.light > 130;
    this.gap = 0;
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
  // Separate a central helmet sample from shoulder colors. Let a runner lean
  // either way by pooling the brightest and most saturated jersey samples.
  signature(img, x, y) {
    let lum = 0,
      blue = 0,
      light = 0,
      red = 0;
    for (let j = -2; j <= 2; j += 2)
      for (let i = -2; i <= 2; i += 2) {
        const k = 4 * ((y + j) * this.w + x + i);
        lum += (img[k] + img[k + 1] + img[k + 2]) / 27;
      }
    for (let j = 5; j <= 15 && y + j < this.h; j += 2)
      for (let i = -8; i <= 8; i += 2) {
        const k = 4 * ((y + j) * this.w + x + i);
        const r = img[k],
          g = img[k + 1],
          b = img[k + 2];
        blue = Math.max(blue, b - g);
        red = Math.max(red, r - g);
        light = Math.max(light, Math.min(r, g, b));
      }
    let above = 0,
      white = 0;
    for (let u = -3; u <= 3; u += 2) {
      const k = 4 * ((y - 7) * this.w + x + u);
      above += (img[k] + img[k + 1] + img[k + 2]) / 12;
    }
    for (let j = 4; j <= 9; j += 2)
      for (let i = -8; i <= 8; i += 2) {
        const k = 4 * ((y + j) * this.w + x + i);
        if (img[k] > 102 && img[k + 1] > 105 && img[k + 2] > 105) white++;
      }
    let peak = 0,
      under = 0;
    if (this.small) {
      for (let j = -2; j <= 2; j++)
        for (let i = -2; i <= 2; i++) {
          let k = ((y + j) * this.w + x + i) * 4;
          peak += Math.min(img[k], img[k + 1], img[k + 2]) / 25;
          k += this.w * 4 * 7;
          under += Math.max(img[k + 2] - img[k + 1], img[k] - img[k + 1]) / 25;
        }
    }
    let torso = 0;
    if (this.identity?.dark) {
      for (let j = 8; j <= 18 && y + j < this.h; j += 2)
        for (let i = -5; i <= 5; i += 2) {
          const k = 4 * ((y + j) * this.w + x + i);
          if (img[k] > 95 && img[k + 1] > 100 && img[k + 2] > 100) torso++;
        }
    }
    return { lum, blue, light, red, above, white, peak, under, torso };
  }
  step(img, t, peers = []) {
    const dt = (t - this.time) * 30;
    if (t <= this.lastSeen + 0.001) return null;
    if (t - this.lastSeen > 7 / 30) return { lost: true };
    this.lastSeen = t;
    // A shared tab can repeat a frame while the source is decoding.
    // Preserve velocity and measure elapsed motion from the last new picture.
    const patch = this.patch(img, this.x, this.y);
    if (!this.gap && patch.every((v, k) => v === this.previous[k])) {
      this.time = Math.max(this.time, t - 1 / 15);
      return { t, x: this.x, y: this.y, error: this.error || 0, manual: false };
    }

    let px = Math.round(this.x + this.vx * dt),
      py = Math.round(this.y + this.vy * dt);
    // When two tracks run together and overlap, the still visible helmet
    // constrains where its hidden neighbor can plausibly reappear.
    if (this.identity.dark && !this.gap) {
      this.peer = peers.find(
        (m) =>
          !m.identity.dark &&
          !m.gap &&
          Math.hypot(px - m.x, py - m.y) < 12 &&
          m.vx * this.vx + m.vy * this.vy > 0,
      );
      if (this.peer) this.closeUntil = t + 0.55;
    }
    const neighbor = this.peer;
    const close =
      neighbor &&
      neighbor.lastSeen === t &&
      !neighbor.gap &&
      t < this.closeUntil;
    if (close && this.gap) {
      px = Math.round(0.28 * px + 0.72 * neighbor.x);
      py = Math.round(0.28 * py + 0.72 * neighbor.y);
    }
    const radius = Math.min(54, 15 + Math.ceil(Math.max(0, dt - 1) * 5));
    const seed = this.identity;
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
          if (
            (seed.dark || this.small) &&
            (Math.abs(b - py) > 4 + dt * 1.35 ||
              Math.abs(a - px) > 7 + dt * 2.8)
          )
            continue;
          if (
            close &&
            (Math.abs(b - neighbor.y) > 8 ||
              Math.hypot(a - neighbor.x, b - neighbor.y) > 12)
          )
            continue;
          const index = (b * this.w + a) * 4;
          let cost = 0,
            k = 0;
          for (const { offset, weight } of this.samples) {
            let n = index + offset;
            for (let c = 0; c < 3; c++, k++) {
              const v = img[n + c];
              cost +=
                weight *
                ((this.small ? 0.83 : 0.57) * Math.abs(v - this.ref[k]) +
                  (this.small ? 0.17 : 0.43) * Math.abs(v - this.seed[k]));
            }
          }
          const value = cost / this.weight,
            sign = this.signature(img, a, b),
            helmet = Math.abs(sign.lum - seed.lum),
            jersey = Math.max(
              0,
              seed.blue - sign.blue - 12,
              seed.red - sign.red - 12,
              seed.light - sign.light - 25,
            ),
            dark = seed.dark,
            shape = dark
              ? Math.max(0, sign.lum - 40) * 1.1 +
                Math.max(0, 6 - sign.white) * 6 +
                Math.max(0, 20 + sign.lum - sign.above) * 0.4 +
                Math.max(0, 10 - sign.torso) * 1.4
              : 0,
            score = this.small
              ? 0.34 * value +
                Math.max(0, 140 - sign.peak) * 0.54 +
                Math.max(0, 50 - sign.under) * 0.6 +
                (0.36 * ((a - px) ** 2 + (b - py) ** 2)) / Math.max(1, dt * dt)
              : shape +
                (close
                  ? 0.09 *
                    ((b - neighbor.y) ** 2 + (a - neighbor.x) ** 2 * 0.18)
                  : 0) -
                (dark && this.torso > 14 ? Math.min(sign.torso, 22) * 1.4 : 0) +
                helmet * 0.2 +
                jersey * 0.19 +
                value * (dark ? 0.57 : 1) +
                (0.18 * ((a - px) ** 2 + (b - py) ** 2)) / Math.max(1, dt * dt);
          if (score < best) {
            best = score;
            x = a;
            y = b;
            error = value;
            this.info = { helmet, jersey, sign, shape, dark };
          }
        }
    };
    search(px, py, radius, 2);
    if (x !== undefined) search(x, y, 2, 1);
    const weak =
      x === undefined ||
      (this.small
        ? this.info.sign.peak < 79 || this.info.sign.under < 32 || error > 70
        : this.info.dark
          ? this.info.shape > 19 ||
            (close &&
              (this.info.sign.lum > 46 ||
                this.info.sign.white < 6 ||
                Math.hypot(neighbor.x - x, neighbor.y - y) < 7)) ||
            (this.gap &&
              (this.info.sign.white < 5 || this.info.sign.torso < 5)) ||
            error > 68
          : error > 51 || this.info.helmet > 68 || this.info.jersey > 55);
    if (weak) {
      this.gap++;
      if (
        dt > (close ? 18 : 15) ||
        px < 10 ||
        py < 10 ||
        px >= this.w - 10 ||
        py >= this.h - 10
      )
        return { lost: true };
      return { x: px, y: py, t, error: null, predicted: true };
    }
    this.torso = 0.6 * (this.torso || 0) + 0.4 * this.info.sign.torso;
    this.weak = error > (this.small ? 60 : 43);
    const recovered = !!this.gap;
    this.gap = 0;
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
    return { t, x, y, error, recovered, manual: false };
  }
}
if (typeof module !== "undefined") module.exports = FeatureTrack;
