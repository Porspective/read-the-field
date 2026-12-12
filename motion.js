"use strict";
// Estimate background translation between frames. Each grid cell contributes
// one textured point. The winning displacement must agree across several cells.
class PanMeter {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.x = 0;
    this.y = 0;
    this.prev = null;
    this.vx = 0;
    this.vy = 0;
    this.segment = 0;
  }
  read(rgba, t) {
    const { w, h } = this,
      gray = new Uint8Array(w * h);
    for (let i = 0; i < gray.length; i++)
      gray[i] = (rgba[i * 4] + 2 * rgba[i * 4 + 1] + rgba[i * 4 + 2]) >> 2;
    const dt = t - this.t;
    const prev = this.prev;
    this.prev = gray;
    this.t = t;
    if (!prev) return this.result(t, 0);
    if (dt <= 0 || dt > 0.23 || w < 96 || h < 96) return this.break(t);
    const shiftX = Math.round(this.vx * dt),
      shiftY = Math.round(this.vy * dt);
    const margin = Math.min(38, Math.floor(Math.min(w, h) / 4));
    const radius = Math.min(margin - 5, Math.max(8, Math.round(dt * 250)));
    const cells = [];
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 6; col++) {
        const cx = Math.floor(margin + ((col + 0.5) * (w - 2 * margin)) / 6),
          cy = Math.floor(margin + ((row + 0.5) * (h - 2 * margin)) / 4);
        let peak = 0,
          ix,
          iy;
        for (let b = cy - 8; b <= cy + 8; b += 4)
          for (let a = cx - 8; a <= cx + 8; a += 4) {
            const k = b * w + a;
            const strength = Math.min(
              Math.abs(prev[k - 2] - prev[k + 2]),
              Math.abs(prev[k - 2 * w] - prev[k + 2 * w]),
            );
            if (strength > peak) {
              ix = a;
              iy = b;
              peak = strength;
            }
          }
        if (peak < 20) continue;
        let best = Infinity,
          dx,
          dy;
        const center = iy * w + ix;
        const search = (x, y, r, step) => {
          for (let j = y - r; j <= y + r; j += step)
            for (let i = x - r; i <= x + r; i += step) {
              if (
                ix + i < 5 ||
                iy + j < 5 ||
                ix + i >= w - 5 ||
                iy + j >= h - 5
              )
                continue;
              const offset = j * w + i;
              let diff = 0;
              for (let s = -4; s <= 4; s += 2) {
                const k = center + s * w;
                for (let u = k - 4; u <= k + 4; u += 2)
                  diff += Math.min(70, Math.abs(prev[u] - gray[u + offset]));
                if (diff >= best) break;
              }
              diff += 0.85 * (Math.abs(i - shiftX) + Math.abs(j - shiftY));
              if (diff < best) {
                best = diff;
                dx = i;
                dy = j;
              }
            }
        };
        search(shiftX, shiftY, radius, 2);
        if (dx !== undefined) search(dx, dy, 2, 1);
        if (best < 550) cells.push({ dx, dy, row, col });
      }
    let group = [];
    for (const c of cells) {
      const support = cells.filter(
        (q) => Math.abs(q.dx - c.dx) <= 1 && Math.abs(q.dy - c.dy) <= 1,
      );
      if (support.length > group.length) group = support;
    }
    if (
      group.length < 4 ||
      group.length < cells.length * 0.32 ||
      new Set(group.map((c) => c.col)).size < 3
    )
      return this.break(t);
    const avg = (key) => group.reduce((s, c) => s + c[key], 0) / group.length;
    const x = avg("dx"),
      y = avg("dy");
    this.x += x;
    this.y += y;
    this.vx = 0.25 * this.vx + (0.75 * x) / dt;
    this.vy = 0.25 * this.vy + (0.75 * y) / dt;
    return this.result(t, group.length);
  }
  break(t) {
    this.segment++;
    this.x = this.y = this.vx = this.vy = 0;
    return this.result(t, 0);
  }
  result(t, votes) {
    return { t, x: this.x, y: this.y, votes, segment: this.segment };
  }
}
if (typeof module !== "undefined") module.exports = PanMeter;
