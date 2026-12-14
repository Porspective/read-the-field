"use strict";
// The field mask and all fitted coordinates are local to this video frame.
class FieldEdges {
  constructor() {
    this.sample = document.createElement("canvas");
    this.reader = this.sample.getContext("2d", { willReadFrequently: true });
    this.reset();
  }
  reset() {
    this.time = -Infinity;
    this.lines = [];
  }
  // Fit a line to edge candidates from independent strips across the image.
  // Keep only the span supported by inliers. Refit to smooth pixel quantization.
  static fit(points, span, limit, minimum, loose = false) {
    if (points.length < minimum) return null;
    let best = [],
      score = 0;
    for (
      let i = 0;
      i < points.length;
      i += Math.max(1, Math.floor(points.length / 24))
    ) {
      const [a, b] = points[i];
      for (
        let j = points.length - 1;
        j > i;
        j -= Math.max(1, Math.floor(points.length / 21))
      ) {
        const [c, d] = points[j];
        if (c - a < span * 0.24) break;
        const m = (d - b) / (c - a);
        if (Math.abs(m) > limit) continue;
        const group = points.filter(
          ([x, y]) => Math.abs(y - b - m * (x - a)) < (loose ? 3.2 : 2),
        );
        const strength =
          group.length * (0.55 + (group.at(-1)[0] - group[0][0]) / span);
        if (strength > score) {
          score = strength;
          best = group;
        }
      }
    }
    if (best.length < minimum) return null;
    const left = best[0][0],
      right = best.at(-1)[0];
    if (
      right - left < span * 0.34 ||
      (best.length * 4) / (right - left) < (loose ? 0.24 : 0.41)
    )
      return null;
    let x = 0,
      y = 0,
      xy = 0,
      xx = 0;
    for (const [u, v] of best) {
      x += u;
      y += v;
      xy += u * v;
      xx += u * u;
    }
    const m = (best.length * xy - x * y) / (best.length * xx - x * x),
      b = (y - m * x) / best.length;
    return [left, m * left + b, right, m * right + b];
  }
  static label(lines) {
    return (
      [
        ...new Set(
          lines.map((l) =>
            l.type === "goal" ? "Goal line · gold" : "Sideline · cyan",
          ),
        ),
      ].join("  /  ") || "No clear boundary"
    );
  }
  static detect(data, w, h) {
    const mask = new Uint8Array(w * h); // 1 grass, 2 light paint, 3 colored end zone
    let turf = 0;
    for (let i = 0, j = 0; i < mask.length; i++, j += 4) {
      const r = data[j],
        g = data[j + 1],
        b = data[j + 2];
      if (g > 132 && Math.max(r, g, b) - Math.min(r, g, b) < 46 && b > g * 0.79)
        mask[i] = 2;
      else if (g > 34 && g >= r * 0.94 && g > b + 10 && r > b - 16 && g < 238) {
        mask[i] = 1;
        turf++;
      } else if (g > 132 && Math.max(r, g, b) - Math.min(r, g, b) < 48)
        mask[i] = 2;
      else if ((b > g + 14 && b > r + 17) || (r > g + 30 && r > b + 28))
        mask[i] = 3;
    }
    if (turf < w * h * 0.12) return [];
    const lines = [];
    for (const s of [1, -1]) {
      const painted = [],
        outer = [];
      // Look inward from each touchline. A yard stripe has grass on both sides.
      for (let x = 2; x < w - 2; x += 4) {
        for (let d = 2; d < h * 0.51; d++) {
          const y = s === 1 ? d : h - 1 - d,
            k = y * w + x,
            step = s * w;
          if (mask[k] !== 1 || mask[k - step] === 1) continue;
          let inside = 0,
            outside = 0;
          for (let j = 1; j <= 10; j++) {
            inside += +(mask[k + step * j] === 1);
            outside += +(mask[k - step * j] === 1);
          }
          if (inside < 7) continue;
          const solid =
            mask[k - step] === 2 &&
            mask[k - 2 * step] === 2 &&
            mask[k - 3 * step] === 2 &&
            mask[k - 4 * step] === 2;
          if ((outside > 3 && !solid) || (s === -1 && !solid)) continue;
          if (
            solid ||
            (mask[k - step] === 2 && mask[k - 2 * step] === 2 && outside < 3)
          ) {
            if (painted.at(-1)?.[0] !== x) painted.push([x, y]);
            if (solid) break;
          }
          if (d > 11 && outside < 4 && outer.at(-1)?.[0] !== x)
            outer.push([x, y]);
        }
      }
      let edge = FieldEdges.fit(painted, w, 0.38, Math.ceil(w * 0.085));
      if (!edge && s > 0) {
        edge = FieldEdges.fit(outer, w, 0.19, Math.ceil(w * 0.062), true);
        if (edge) {
          // A broadcast graphic running along the bottom can mimic a sideline.
          const mid = (edge[1] + edge[3]) / 2;
          if (mid > h * 0.49) edge = null;
        }
      }
      if (edge && !(s === -1 && Math.max(edge[1], edge[3]) > h * 0.91))
        lines.push({ type: "side", sign: s, edge });
    }
    for (const s of [1, -1]) {
      const goal = [];
      for (let y = 3; y < h * 0.91; y += 4) {
        for (let d = 12; d < w - 8; d++) {
          const x = s > 0 ? d : w - 1 - d,
            k = y * w + x;
          if (mask[k] !== 1 || mask[k - s] === 1) continue;
          let grass = 0,
            paint = 0,
            band = 0;
          for (let j = 1; j <= 10; j++) {
            grass += +(mask[k + s * j] === 1);
            paint += +(mask[k - s * j] === 3);
            if (j <= 6) band += +(mask[k - s * j] === 2);
          }
          if (grass >= 7 && paint >= 5 && (band || paint >= 8)) {
            goal.push([y, x]);
            break;
          }
        }
      }
      const g = FieldEdges.fit(goal, h, 2, Math.ceil(h * 0.06));
      if (g)
        lines.push({ type: "goal", sign: s, edge: [g[1], g[0], g[3], g[2]] });
    }
    // At the end of a long run a goal line can appear nearly horizontal.
    // Require a white stripe with solid colored paint farther into the end zone.
    if (!lines.some((l) => l.type === "goal")) {
      for (const s of [1, -1]) {
        const points = [];
        for (let x = 2; x < w; x += 4) {
          for (let y = 17; y < h * 0.84; y++) {
            const k = y * w + x,
              step = s * w;
            if (mask[k] !== 1 || mask[k - step] !== 2) continue;
            let paint = 0,
              inside = 0;
            for (let j = 1; j <= 16; j++) {
              paint += +(mask[k - j * step] === 3);
              inside += +(mask[k + j * step] === 1);
            }
            if (inside >= 11 && paint >= 7) {
              points.push([x, y]);
              break;
            }
          }
        }
        const edge = FieldEdges.fit(points, w, 0.7, Math.ceil(w * 0.052));
        if (edge && Math.abs(edge[3] - edge[1]) > 0.12 * (edge[2] - edge[0])) {
          lines.push({ type: "goal", sign: -s, edge });
          break;
        }
      }
    }
    return lines.map(({ type, sign, edge }) => ({
      type,
      sign,
      edge: edge.map((v, i) => v / (i % 2 ? h : w)),
    }));
  }
  read(src, t) {
    if (t >= this.time && t - this.time < 0.048) return this.lines;
    const w = 384,
      h = Math.round(
        (w * (src.videoHeight || src.height)) / (src.videoWidth || src.width),
      );
    if (!Number.isFinite(h) || h < 45 || h > 720) return [];
    if (this.sample.width !== w || this.sample.height !== h) {
      this.sample.width = w;
      this.sample.height = h;
    }
    this.reader.drawImage(src, 0, 0, w, h);
    const lines = FieldEdges.detect(
      this.reader.getImageData(0, 0, w, h).data,
      w,
      h,
    );
    if (t >= this.time && t - this.time < 0.18) {
      for (const a of lines) {
        const old = this.lines.find(
          (b) => b.type === a.type && b.sign === a.sign,
        );
        if (old && a.edge.every((v, i) => Math.abs(v - old.edge[i]) < 0.023))
          a.edge = a.edge.map((v, i) => 0.65 * v + 0.35 * old.edge[i]);
      }
    }
    this.time = t;
    return (this.lines = lines);
  }
  draw(ctx, src, t, x, y, w, h) {
    const lines = this.read(src, t);
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    const unit = Math.max(0.8, Math.min(2, w / 700));
    for (const { edge, type, sign } of lines) {
      const [a, b, c, d] = edge.map((v, i) => v * (i % 2 ? h : w));
      const color = type === "side" ? "#56f3ff" : "#ffe282";
      ctx.save();
      ctx.translate(a, b);
      ctx.rotate(Math.atan2(d - b, c - a));
      const length = Math.hypot(c - a, d - b);
      const outer = (type === "side" ? -sign : sign) * 10 * unit;
      const g = ctx.createLinearGradient(0, 0, 0, outer);
      g.addColorStop(0, color + "80");
      g.addColorStop(1, color + "00");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, length, outer);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(length, 0);
      ctx.strokeStyle = "#031b25b8";
      ctx.lineWidth = 3.8 * unit;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.1 * unit;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    return lines;
  }
}
if (typeof module !== "undefined") module.exports = FieldEdges;
