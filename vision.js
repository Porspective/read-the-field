"use strict";
const Vision = (() => {
  const median = (a) =>
    a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
  function terrain(rgba, w, h) {
    let snow = false;
    const green = (x, y) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return false;
      const i = 4 * ((y | 0) * w + (x | 0)),
        r = rgba[i],
        g = rgba[i + 1],
        b = rgba[i + 2];
      if (snow)
        return (
          r > 152 &&
          g > 160 &&
          b > 165 &&
          b - r >= -6 &&
          b - r < 52 &&
          Math.abs(g - r) < 30
        );
      return g > 36 && g >= 0.94 * r && g > b + 10 && r > b - 12 && g < 240;
    };
    const rows = [],
      dense = [];
    for (let y = 0; y < h; y += 5) {
      let n = 0;
      for (let x = 0; x < w; x += 6) n += green(x, y);
      if (n > (w / 6) * 0.18) rows.push(y);
      if (n > (w / 6) * 0.5) dense.push(y);
    }
    // Snow must cover a substantial contiguous portion of the field.
    // A few white jerseys or isolated graphics are insufficient.
    if (rows.length < (h / 5) * 0.14) {
      snow = true;
      const white = [];
      for (let y = 0; y < h; y += 5) {
        let n = 0;
        for (let x = 0; x < w; x += 6) n += green(x, y);
        if (n > (w / 6) * 0.46) white.push(y);
      }
      if (white.length >= (h / 5) * 0.3 && white.some((y) => y > h * 0.56)) {
        rows.splice(0, rows.length, ...white);
      } else snow = false;
    }
    if (rows.length < (h / 5) * 0.07) return null;
    // A thin strip of green behind the bench is not a sideline.
    // Require rows of continuous turf across most of the picture.
    const edge = dense.find((y, i) => dense[i + 3] - y <= 25);
    const low = rows[0],
      high = rows.at(-1),
      mid = low + (high - low > w * 0.38 ? 0.5 : 0.35) * (high - low);
    const dim = Math.max(w * 0.44, Math.min(w * 0.6, (high - low) * 2.1));
    const top = Math.round(mid - dim * (high - low > w * 0.38 ? 0.5 : 0.54));
    // Overlap the tiles around midfield so a player on a seam has a complete box.
    const tiles = [0, 0.5, 1].map((x) => [Math.round((w - dim) * x), top, dim]);
    return { green, tiles, low, high, snow, edge: snow ? low : (edge ?? low) };
  }
  function onField(boxes, img, w, h, field) {
    const { green, low, high, edge } = field;
    // Large bodies and isolated runners are expected on a broadcast zoom.
    // Require strong detector evidence and field coverage around the player.
    const broad = high - low > w * 0.35;
    const sideline = low > h * 0.24 && high - low < w * 0.32;
    const closeLimit = Math.min(w * 0.36, h * 0.64);
    const viable = [];
    for (const b of boxes) {
      const foot = b.y + 0.5 * b.h;
      if (
        b.score < 0.21 ||
        b.h < Math.max(14, w * 0.015) ||
        b.h > closeLimit ||
        (b.h > Math.min(w * 0.142, h * 0.34) &&
          (!(broad || sideline) || b.score < 0.52)) ||
        b.w > b.h * 0.98 ||
        foot <
          Math.max(low + 0.38 * b.h, edge + Math.min(0.48 * b.h, w * 0.036)) ||
        foot >
          (low > h * 0.2 && !broad && !sideline
            ? low + 0.67 * (high - low)
            : high + 0.075 * b.h) ||
        b.x < w * 0.04 ||
        b.x > w * 0.96
      )
        continue;
      let grass = 0;
      for (const f of [-0.45, -0.16, 0.08])
        for (const i of [-0.9, -0.6, 0.6, 0.9])
          grass += green(b.x + i * b.w, foot + f * b.h);
      if (
        grass < ((broad || sideline) && b.score > 0.68 ? 3 : 5) ||
        (grass < 8 &&
          foot - low < b.h &&
          !(sideline && b.score > 0.64 && b.h > w * 0.11))
      )
        continue;
      // Sample the jersey, suppressing field pixels and white stripes.
      let r = 0,
        g = 0,
        blue = 0,
        n = 0;
      for (let y = b.y - 0.28 * b.h; y < b.y + 0.02 * b.h; y += 2)
        for (let x = b.x - 0.28 * b.w; x < b.x + 0.28 * b.w; x += 2) {
          if (green(x, y)) continue;
          const j = 4 * ((y | 0) * w + (x | 0));
          r += img[j];
          g += img[j + 1];
          blue += img[j + 2];
          n++;
        }
      if (!n) continue;
      const rgb = [r / n, g / n, blue / n],
        light = (r + 2 * g + blue) / (4 * n);
      // Estimate helmet location from the top of the silhouette. A leaning
      // receiver often has a helmet well to one side of the box center.
      let cx = b.x,
        cy = b.y - b.h * 0.35,
        best = -Infinity;
      const radius = Math.max(2, Math.round(b.h * 0.074));
      const step = Math.max(2, Math.round(b.h / 46));
      for (let y = b.y - b.h * 0.43; y < b.y - b.h * 0.2; y += step)
        for (let x = b.x - b.w * 0.39; x <= b.x + b.w * 0.39; x += step) {
          let peak = 0,
            body = 0,
            turf = 0;
          for (let j = -1; j <= 1; j++)
            for (let k = -1; k <= 1; k++) {
              const u = x + j * radius * 0.74,
                v = y + k * radius * 0.74;
              if (green(u, v)) turf++;
              const i = 4 * ((v | 0) * w + (u | 0));
              const l = (img[i] + img[i + 1] + img[i + 2]) / 3;
              peak += l;
              if (!green(u, v + radius * 2.1)) body++;
            }
          const contrast =
            Math.abs(peak / 9 - 117) * 0.65 -
            turf * 9 +
            body * 2 -
            2.8 * Math.abs(y - (b.y - 0.39 * b.h)) -
            Math.abs(x - b.x) * 0.72;
          if (contrast > best) {
            best = contrast;
            cx = x;
            cy = y;
          }
        }
      viable.push({ ...b, grass, rgb, light, foot, cx, cy });
    }
    if (!viable.length) return [];
    const typical = median(viable.map((b) => b.h));
    const group = viable.filter(
      (b) => b.h <= typical * 1.58 && b.h >= typical * 0.48,
    );
    for (const b of group) {
      b.near = group.filter(
        (a) =>
          a !== b && Math.hypot(b.x - a.x, (b.y - a.y) * 0.6) < typical * 4.4,
      ).length;
      b.close =
        (broad || sideline) &&
        b.h > w * 0.075 &&
        b.score > 0.61 &&
        b.grass >= 4;
      b.rank =
        b.score +
        0.03 * b.grass +
        0.07 * Math.min(b.near, 5) +
        (b.close ? 0.12 : 0) -
        0.5 * Math.abs(b.x / w - 0.5);
      if (b.w / b.h < 0.35 && b.light > 78 && b.light < 158) b.rank -= 0.38;
    }
    return group
      .filter((b) => b.near >= 2 || (b.near === 1 && b.score > 0.55) || b.close)
      .sort((a, b) => b.rank - a.rank);
  }
  // A likely line needs a dense cluster with bodies spaced behind it.
  // This is a side-view alignment cue, not a quarterback identification.
  function alignment(boxes) {
    if (boxes.length < 5) return null;
    const H = median(boxes.map((b) => b.h));
    const mid = median(boxes.map((b) => b.y));
    let best = null;
    for (const slope of [0, -0.5, 0.5, -0.95, 0.95]) {
      const distance = (b) => b.x - (b.y - mid) * slope;
      for (const b of boxes) {
        const core = boxes.filter(
          (a) => Math.abs(distance(a) - distance(b)) < H * 0.93,
        );
        if (core.length < 3) continue;
        const center = median(core.map(distance));
        for (const direction of [-1, 1]) {
          const depth = (a) => (direction * (distance(a) - center)) / H;
          const backs = boxes.filter(
            (a) =>
              depth(a) > 1.45 &&
              depth(a) < 3.85 &&
              Math.abs(a.y - mid) < H * 0.95 &&
              a.h > 0.64 * H,
          );
          const pair = backs.some((a) =>
            backs.some(
              (q) =>
                a !== q &&
                Math.abs(depth(q) - depth(a)) < 1.15 &&
                Math.abs(a.y - q.y) < H * 0.85 &&
                Math.abs(a.light - q.light) < 75,
            ),
          );
          if (!pair) continue;
          const score = core.length - 0.65 * Math.abs(slope);
          if (!best || best.score < score) best = { score, backs, core };
        }
      }
    }
    return best;
  }
  function heads(boxes, spread = false) {
    const selected = [];
    // On wide library openers avoid spending every slot on one cluster.
    // Keep the highest-ranked starter, then balance confidence with separation.
    const remaining = boxes.slice();
    while (remaining.length) {
      if (spread && selected.length) {
        const score = (b) =>
          b.score +
          0.32 *
            Math.min(
              1,
              ...selected.map(
                (a) =>
                  Math.hypot(a.cx - b.cx, a.cy - b.cy) /
                  (1.7 * Math.max(a.h, b.h)),
              ),
            );
        remaining.sort((a, b) => score(b) - score(a));
      }
      const b = remaining.shift();
      if (
        b.score < 0.27 ||
        selected.some(
          (a) => Math.hypot(a.x - b.x, a.y - b.y) < 0.49 * Math.min(b.h, a.h),
        )
      )
        continue;
      selected.push(b);
      if (selected.length === 6) break;
    }
    return selected;
  }
  return { terrain, onField, heads, alignment };
})();

if (typeof module !== "undefined") module.exports = Vision;
