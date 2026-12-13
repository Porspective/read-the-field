"use strict";
const Overhead = (() => {
  // For wide, line-horizontal, pre-snap drone footage. Score nearby patches
  // of white, dark blue and shadow with integral images. Skip the outer
  // strips where the bench typically appears, then suppress duplicate hits.
  function detect(img, w, h) {
    const W = w + 1,
      sz = W * (h + 1),
      white = new Int32Array(sz),
      ink = new Int32Array(sz),
      shade = new Int32Array(sz);
    for (let y = 0; y < h; y++) {
      let a = 0,
        b = 0,
        c = 0;
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4,
          r = img[i],
          g = img[i + 1],
          v = img[i + 2],
          j = (y + 1) * W + x + 1;
        if (v > 156 && r > 140 && g > 144 && v > g - 8 && v > r - 8) a++;
        if (v > g + 6 && v > r + 4 && g < 115) b++;
        if (g < 82 && r < 90) c++;
        white[j] = white[j - W] + a;
        ink[j] = ink[j - W] + b;
        shade[j] = shade[j - W] + c;
      }
    }
    const sum = (m, i, r) =>
      m[i + r * W + r] -
      m[i - (r + 1) * W + r] -
      m[i + r * W - r - 1] +
      m[i - (r + 1) * W - r - 1];
    const scale = w / 1152,
      r = Math.max(4, Math.round(8 * scale)),
      candidates = [];
    for (let y = r + 1; y < h - r; y += 2)
      for (
        let x = Math.max(r + 1, Math.floor(0.075 * w));
        x < w * 0.925 && x < w - r;
        x += 2
      ) {
        const k = y * W + x,
          n = sum(white, k, r),
          d = sum(ink, k, r),
          s = sum(shade, k, r);
        if (n < 0.25 * r * r || d < 0.03 * r * r || s < 0.3 * r * r) continue;
        const score =
          Math.sqrt(n * d) + Math.sqrt(n * s) * 1.2 + Math.min(d, n) * 0.5;
        candidates.push({ cx: x, cy: y, score, n, d });
      }
    // Dark jerseys generate stronger peaks than all-white practice gear.
    const strongInk =
      candidates.filter((p) => p.d > 1.25 * r * r).length >
      candidates.length * 0.08;
    const kept = [];
    for (const b of candidates.sort((a, b) => b.score - a.score)) {
      if (
        b.score < Math.max(1.35 * r * r, candidates[0].score * 0.32) ||
        kept.some(
          (p) =>
            Math.hypot(p.cx - b.cx, p.cy - b.cy) <
            r * (Math.abs(b.cx / w - 0.5) > 0.3 ? 3 : 2.05),
        )
      )
        continue;
      if (b.score < 0.6 * candidates[0].score && strongInk) continue;
      kept.push(b);
      if (kept.length === 23) break;
    }
    // In a packed pre-snap formation the deep official can outrank
    // one of the linemen. Look for an isolated central figure beyond
    // the offensive backfield before applying the roster limit.
    const depth = kept.slice().sort((a, b) => b.cy - a.cy);
    if (depth.length >= 22) {
      const [last, back] = depth;
      if (
        last.cy - back.cy > 5 * r &&
        last.cy - depth[11].cy > r * 20 &&
        Math.abs(last.cx - w / 2) < 0.18 * w
      ) {
        kept.splice(kept.indexOf(last), 1);
      }
    }
    if (kept.length > 22) kept.pop();
    kept.sort((a, b) => a.cy - b.cy || a.cx - b.cx);
    // Estimate the line of scrimmage once, before players cross it.
    let split = 0,
      largest = 0;
    for (
      let i = Math.floor(kept.length * 0.4);
      i <= Math.ceil(kept.length * 0.6) && i < kept.length;
      i++
    ) {
      if (i && kept[i].cy - kept[i - 1].cy > largest) {
        largest = kept[i].cy - kept[i - 1].cy;
        split = i;
      }
    }
    return kept.map(({ cx, cy, score }, j) => {
      const i = (cy * w + cx) * 4,
        rgb = Array.from(img.slice(i, i + 3));
      return {
        cx,
        cy,
        upper: j < split,
        strongInk,
        x: cx - r,
        y: cy - r,
        h: 2 * r,
        w: 2 * r,
        score: Math.min(1, score / (3 * r * r)),
        rgb,
        light: rgb[1],
      };
    });
  }
  // Bird's-eye footage has no consistent helmet-to-shoulder direction. Match
  // a disk around each player, giving the central pixels most influence.
  class Track {
    constructor(img, w, h, x, y, t, size, upper, strongInk) {
      // Dark opposing jerseys can look like the target helmet in contact.
      // In that case keep more weight on its surrounding white jersey.
      this.jerseyWeight = strongInk ? 3 : 0.4;
      this.upper = upper;
      Object.assign(this, {
        w,
        h,
        x,
        y,
        time: t,
        lastSeen: t,
        vx: 0,
        vy: 0,
        gap: 0,
      });
      const r = (this.radius = Math.max(
        5,
        Math.min(14, Math.round((size || w / 64) / 2)),
      ));
      const offsets = [],
        weights = [];
      for (let j = -r; j <= r; j += 2)
        for (let i = -r; i <= r; i += 2) {
          const d = (i * i + j * j) / (r * r);
          if (d > 1.1) continue;
          offsets.push((j * w + i) * 4);
          weights.push(1 - 0.65 * d);
        }
      const total = weights.reduce((a, b) => a + b, 0);
      this.off = Int32Array.from(offsets);
      this.wt = Float32Array.from(weights, (v) => v / total);
      this.ref = this.prev = this.sample(img, x, y);
    }
    sample(img, x, y) {
      const a = new Uint8Array(this.off.length);
      for (let i = 0; i < a.length; i++)
        a[i] = img[(y * this.w + x) * 4 + this.off[i] + 1];
      return a;
    }
    step(img, t, peers = []) {
      const { x, y, w, h, vx, vy, off, wt, ref, prev, radius: r } = this,
        dt = 30 * (t - this.time);
      if (t <= this.lastSeen + 0.001) return null;
      this.lastSeen = t;
      if (dt > 12) return { lost: true };
      const px = x + vx * dt,
        py = y + vy * dt;
      let best = Infinity,
        bx,
        by,
        error;
      const scan = (cx, cy, range, step) => {
        for (let b = cy - range; b <= cy + range; b += step)
          for (let a = cx - range; a <= cx + range; a += step) {
            if (a < r || b < r || a >= w - r || b >= h - r) continue;
            let cost =
              (0.32 * ((a - px) ** 2 + (b - py) ** 2)) / Math.max(dt, 1);
            if (cost >= best) continue;
            const k = (b * w + a) * 4 + 1;
            let diff = 0;
            for (let i = 0; i < off.length; i++) {
              const l = img[k + off[i]];
              diff +=
                wt[i] *
                Math.min(
                  120,
                  Math.abs(l - prev[i]) * 0.86 + Math.abs(l - ref[i]) * 0.14,
                );
              if (diff + cost >= best) break;
            }
            if (diff + cost >= best) continue;
            if (
              peers.some(
                (m) =>
                  (m.x - a) ** 2 + (m.y - b) ** 2 <
                  r * r * (this.upper || m.upper ? 1.3 : 3),
              )
            )
              continue;
            best = diff + cost;
            bx = a;
            by = b;
            error = diff;
          }
      };
      scan(
        Math.round(px),
        Math.round(py),
        Math.min(24, 6 + 2 * Math.ceil(dt)),
        2,
      );
      if (bx !== undefined) scan(bx, by, 1, 1);
      if (bx !== undefined) {
        // Recenter on the local uniform rather than accumulating fractional
        // errors as the camera zooms. Discard grass, bare dirt and shadows.
        let sx = 0,
          sy = 0,
          sw = 0;
        const range = Math.round((this.upper ? 1.85 : 1.6) * r);
        for (let v = -range; v <= range; v++)
          for (let u = -range; u <= range; u++) {
            const d = (u * u + v * v) / (range * range);
            if (d >= 1 || bx + u < 0 || bx + u >= w) continue;
            const k = ((by + v) * w + bx + u) * 4,
              g = img[k + 1],
              blue = img[k + 2],
              red = img[k];
            const bright =
              g > 155 && red > 140 && blue > g - 5 && blue > red - 6;
            const dark = g < 102 && blue > g + 5 && blue > red + 4;
            if (!bright && !dark) continue;
            // Players in light helmets may overlap dark defenders. Give adjacent
            // bright jerseys less influence so a nearby block cannot pull both markers.
            if (
              peers.some(
                (m) =>
                  (m.x - bx - u) ** 2 + (m.y - by - v) ** 2 <
                  r * r * (this.upper ? 0.65 : m.upper ? 0.1 : 1.55),
              )
            )
              continue;
            const weight =
              (this.upper
                ? bright
                  ? this.jerseyWeight
                  : blue > g + 12
                    ? 4
                    : 0.55
                : bright
                  ? 1
                  : 0.16) *
              (1 - d) ** 2;
            sw += weight;
            sx += weight * u;
            sy += weight * v;
          }
        if (sw > r * r * 0.23) {
          bx = Math.round(bx + (0.95 * sx) / sw);
          by = Math.round(by + (0.95 * sy) / sw);
        }
      }
      // Keep both centroids distinct after the color update as well.
      if (bx !== undefined) {
        for (const p of peers) {
          const dx = bx - p.x,
            dy = by - p.y,
            d = Math.hypot(dx, dy);
          const limit = r * (!this.upper && !p.upper ? 1.75 : 1.05);
          if (d < limit && d > 0) {
            bx = Math.round(p.x + (dx * limit) / d);
            by = Math.round(p.y + (dy * limit) / d);
          }
        }
      }
      const next =
        bx === undefined || bx < r || by < r || bx >= w - r || by >= h - r
          ? null
          : this.sample(img, bx, by);
      if (!next || error > 64 || Math.max(...next) - Math.min(...next) < 75) {
        this.gap++;
        if (dt > 9 || px < r || px >= w - r || py < r || py >= h - r)
          return { lost: true };
        return {
          x: Math.round(px),
          y: Math.round(py),
          t,
          predicted: true,
          error: null,
        };
      }
      this.vx = 0.4 * vx + (0.6 * (bx - x)) / dt;
      this.vy = 0.4 * vy + (0.6 * (by - y)) / dt;
      const recovered = this.gap > 0;
      Object.assign(this, { x: bx, y: by, time: t, error, gap: 0, prev: next });
      return { x: bx, y: by, t, error, recovered };
    }
  }
  return { detect, Track };
})();
if (typeof module !== "undefined") module.exports = Overhead;
