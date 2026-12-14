"use strict";
const Vision = (() => {
  const capacity = 22;
  const median = (a) =>
    a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
  function terrain(rgba, w, h, detailed = true) {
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
    if (detailed && w >= 560 && high - low >= h * 0.34) {
      const size = Math.round(0.38 * w);
      const start = Math.max(
        0,
        Math.min(h - size, Math.round((edge ?? low) - size * 0.18)),
      );
      const end = Math.max(
        start,
        Math.min(h - size, Math.round(high - size * 0.93)),
      );
      for (const y of end - start > size * 0.18
        ? [start, end]
        : [Math.round((end + start) / 2)]) {
        for (let i = 0; i < 4; i++)
          tiles.push([Math.round((i * (w - size)) / 3), y, size, snow]);
      }
    }
    return { green, tiles, low, high, snow, edge: snow ? low : (edge ?? low) };
  }
  function onField(boxes, img, w, h, field, painted = false) {
    const { green, low, high } = field;
    // An angled goal line can put most of the frame on painted turf.
    // A late first solid-green row should not erase a full formation.
    const endZone =
      painted &&
      !field.snow &&
      high - low > 0.6 * h &&
      field.edge - low > 0.32 * h &&
      boxes.filter(
        (b) =>
          b.h > 0.11 * h && b.score > 0.65 && b.y > 0.2 * h && b.y < field.edge,
      ).length >= 4;
    const edge = endZone ? low : field.edge;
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
        (endZone && b.y < Math.max(h * 0.15, low + 0.48 * b.h)) ||
        b.h < Math.max(14, w * 0.015) ||
        b.h > closeLimit ||
        (b.h > Math.min(w * 0.142, h * 0.34) &&
          (!(broad || sideline) || b.score < 0.52)) ||
        b.w > b.h * (b.score > 0.49 && b.h < w * 0.11 ? 1.34 : 0.98) ||
        foot <
          Math.max(low + 0.38 * b.h, edge + Math.min(0.48 * b.h, w * 0.036)) ||
        foot >
          (low > h * 0.2 && !broad && !sideline
            ? low + 0.67 * (high - low)
            : high + 0.075 * b.h) ||
        (foot > h * 0.89 &&
          b.h < w * 0.06 &&
          Math.abs(b.x - w * 0.5) > w * 0.34) ||
        b.x < w * 0.04 ||
        b.x > w * 0.96
      )
        continue;
      let grass = 0;
      for (const f of [-0.45, -0.16, 0.08])
        for (const i of [-0.9, -0.6, 0.6, 0.9])
          grass += green(b.x + i * b.w, foot + f * b.h);
      // A midfield logo can fill the entire patch around a legitimate
      // player. Require a high-confidence box inside the playing area
      // and green turf farther out on at least two sides.
      if (
        endZone &&
        b.score > 0.64 &&
        b.h > 0.11 * h &&
        b.y > low + 0.75 * b.h &&
        foot < high
      )
        grass = Math.max(5, grass);
      if (
        painted &&
        grass < 5 &&
        broad &&
        b.score > 0.62 &&
        b.h > w * 0.04 &&
        b.y > edge + 1.4 * b.h &&
        foot < high - 0.15 * b.h &&
        b.y < h * 0.76
      ) {
        let sides = 0,
          turfSamples = 0;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          let hits = 0;
          for (const a of [0.9, 1.15, 1.4, 1.65])
            hits += green(b.x + dx * a * b.h, b.y + dy * a * b.h);
          turfSamples += hits;
          if (hits >= 2) sides++;
        }
        if (sides >= 2 || (sides && turfSamples >= 5)) grass = 5;
      }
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
      viable.push({ ...b, grass, rgb, light, foot, cx, cy, endZone });
    }
    if (!viable.length) return [];
    const typical = median(viable.map((b) => b.h));
    const group = viable.filter(
      (b) => b.h <= typical * 1.63 && b.h >= typical * 0.48,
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
      .filter(
        (b) =>
          b.near >= 2 ||
          (b.near === 1 && b.score > 0.52) ||
          b.close ||
          (broad &&
            b.score > 0.66 &&
            b.grass >= 7 &&
            b.foot > edge + 0.85 * b.h),
      )
      .sort((a, b) => b.rank - a.rank);
  }
  // A likely line needs a dense cluster with bodies spaced behind it.
  // This is a side-view alignment cue, not a quarterback identification.
  function alignment(boxes) {
    if (boxes.length < 8) return null;
    const H = median(boxes.map((b) => b.h));
    const mid = median(boxes.map((b) => b.y));
    const similar = (a, b) =>
      a.light == null || b.light == null || Math.abs(a.light - b.light) < 42;
    // Fit a tight line independently of the backfield. A pair of deeper
    // defenders can otherwise turn almost any lineup into "shotgun".
    const fits = [];
    for (const slope of [0, -0.25, 0.25, -0.5, 0.5, -0.8, 0.8]) {
      const distance = (b) => (b.x - (b.y - mid) * slope) / H;
      for (const b of boxes) {
        if (Math.abs(b.y - mid) > 1.6 * H) continue;
        const core = boxes.filter(
          (a) =>
            Math.abs(distance(a) - distance(b)) < 0.45 &&
            Math.abs(a.y - mid) < 2.2 * H &&
            similar(a, b),
        );
        if (core.length < 3) continue;
        const center = median(core.map(distance)),
          y = median(core.map((a) => a.y));
        const error = core.reduce(
          (s, a) => s + Math.abs(distance(a) - center),
          0,
        );
        const score =
          core.length -
          error -
          0.3 * Math.abs(slope) -
          (0.3 * Math.abs(y - mid)) / H;
        fits.push({ core, score, distance, center, y, b });
      }
    }
    fits.sort((a, b) => b.score - a.score);
    for (const best of fits) {
      if (best.score < fits[0].score - 0.85) break;
      const { core, distance, center, y, b } = best;
      for (const direction of [-1, 1]) {
        const d = (a) => direction * (distance(a) - center);
        const aligned = (a) => similar(a, b) && Math.abs(a.y - y) < 1.42 * H;
        const backs = boxes.filter(
          (a) => d(a) > 1.4 && d(a) < 3.52 && aligned(a) && a.h > 0.62 * H,
        );
        if (
          boxes.some(
            (a) =>
              d(a) > 0.45 &&
              d(a) < 1.38 &&
              aligned(a) &&
              Math.abs(a.y - y) < 0.6 * H,
          )
        )
          continue;
        if (
          backs.some(
            (a) =>
              Math.abs(a.y - y) < 0.85 * H &&
              backs.some(
                (q) =>
                  a !== q &&
                  Math.abs(d(q) - d(a)) < 0.98 &&
                  Math.abs(q.y - a.y) > 0.22 * H &&
                  similar(a, q),
              ),
          )
        )
          return { core, backs };
      }
    }
    return null;
  }
  // Some tracks share a target during contact. Count it only once.
  // Keep the body dimensions with each point so a later zoom cannot
  // change an earlier read. Manual marks use the frame's typical size.
  function formation(points, width) {
    const H =
      median(points.map((p) => p.h).filter(Number.isFinite)) || width * 0.071;
    const unique = [];
    for (const p of points) {
      const h = p.h || H;
      if (
        unique.some(
          (q) => Math.hypot(q.x - p.x, q.y - p.y) < Math.min(q.h, h) * 0.21,
        )
      )
        continue;
      unique.push({ ...p, h });
    }
    const n = unique.length;
    if (n < 8 || H > width * 0.145 || !H) return { n, gun: -1 };
    const fit = alignment(unique.map((p) => ({ ...p, y: p.y + 0.35 * p.h })));
    return {
      n,
      gun: fit ? 1 : -1,
    };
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
        b.score < 0.24 ||
        selected.some(
          (a) =>
            Math.hypot(a.x - b.x, a.y - b.y) < 0.31 * Math.min(b.h, a.h) ||
            Math.hypot(a.cx - b.cx, a.cy - b.cy) < 0.24 * Math.min(a.h, b.h),
        )
      )
        continue;
      selected.push(b);
      if (selected.length === capacity) break;
    }
    return selected;
  }
  return { capacity, terrain, onField, heads, alignment, formation };
})();

if (typeof module !== "undefined") module.exports = Vision;
