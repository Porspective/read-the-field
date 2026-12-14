"use strict";
const FilmIdentity = (() => {
  // Look for a head-sized foreground island near the top of the detector
  // box. A bright jersey can otherwise beat the smaller, darker helmet.
  function refine(b, img, w, h, field) {
    if (b.h < 48 || b.h > 240 || field.snow) return b;
    const r = Math.max(4, Math.round(0.077 * b.h)),
      top = Math.round(b.y - b.h / 2);
    // On a painted surface turf color no longer identifies the background.
    // Score a circular edge around the top of each high-confidence box.
    if (b.endZone && b.score > 0.64) {
      const luma = (x, y) => {
        const i = 4 * (Math.round(y) * w + Math.round(x));
        return (img[i] + 2 * img[i + 1] + img[i + 2]) / 4;
      };
      let high = 0,
        point;
      for (let y = top + 0.45 * r; y <= top + 1.55 * r; y += 2)
        for (let x = b.x - b.w * 0.44; x < b.x + b.w * 0.44; x += 2) {
          let edge = 0,
            dark = 0,
            light = 0;
          for (const [dx, dy] of [
            [-1, 0],
            [-0.71, -0.71],
            [0, -1],
            [0.71, -0.71],
            [1, 0],
          ]) {
            const delta =
              luma(x + 0.52 * r * dx, y + 0.52 * r * dy) -
              luma(x + 1.32 * r * dx, y + 1.32 * r * dy);
            if (delta > 24) light++;
            if (delta < -24) dark++;
            edge += Math.min(90, Math.abs(delta));
          }
          const value =
            edge +
            32 * Math.max(dark, light) -
            (18 * Math.abs(x - b.x)) / r -
            (32 * Math.abs(y - top - r)) / r;
          if (value > high) {
            high = value;
            point = { ...b, cx: Math.round(x), cy: Math.round(y) };
          }
        }
      if (high > 255) return point;
    }
    const foreground = (x, y) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return 0;
      const i = 4 * (Math.floor(y) * w + Math.floor(x));
      const R = img[i],
        G = img[i + 1],
        B = img[i + 2];
      return +(
        G < 65 ||
        B > G + 5 ||
        R > G + 12 ||
        B > 115 ||
        R > 162 ||
        !field.green(x, y)
      );
    };
    let best = -Infinity,
      cx = b.cx,
      cy = b.cy;
    for (let y = top - Math.round(r * 1.6); y <= top + 2.25 * r; y += 2)
      for (
        let x = Math.round(b.x - b.w * 0.43);
        x <= b.x + b.w * 0.43;
        x += 2
      ) {
        let inside = 0,
          outside = 0,
          body = 0;
        for (const dx of [-0.7, 0, 0.7]) {
          for (const dy of [-0.65, 0, 0.65])
            inside += foreground(x + r * dx, y + r * dy);
          outside += foreground(x + r * dx, y - r * 1.42);
          body += foreground(x + r * dx, y + r * 1.65);
        }
        if (inside < 6) continue;
        const sides = foreground(x - 1.4 * r, y) + foreground(x + 1.4 * r, y);
        const value =
          inside -
          1.55 * outside -
          sides +
          body * 0.43 -
          (0.43 * Math.abs(y - top - r)) / r -
          (0.38 * Math.abs(x - b.x)) / r;
        if (value > best) {
          best = value;
          cx = x;
          cy = y;
        }
      }
    return best >= 5.6 &&
      Math.hypot(cx - b.cx, cy - b.cy) < 0.26 * b.h &&
      cy >= top - 0.045 * b.h
      ? { ...b, cx, cy }
      : b;
  }
  // With logos in place of team codes, require both scores, the down,
  // distance, clock and quarter. Reject duplicates across every game.
  function resolve(board, db, results) {
    const { scores, sec, q, down, yards } = board;
    if (!scores || !results || !down || !yards || !q || sec == null)
      return null;
    let found;
    for (let i = 0; i < db.snaps.length; i++) {
      const s = db.snaps[i];
      if (
        s[7] !== q ||
        s[4] !== down ||
        s[8] < sec - 6 ||
        s[8] > sec + 1 ||
        (yards === "goal" ? s[5] !== s[6] : s[5] !== yards) ||
        db.games[s[0]][0].slice(0, 4) < "2024"
      )
        continue;
      const [os, ds] = results.plays[i];
      if (
        !(
          (scores[0] === os && scores[1] === ds) ||
          (scores[1] === os && scores[0] === ds)
        )
      )
        continue;
      if (found) return null;
      found = { [db.teams[s[2]]]: os, [db.teams[s[3]]]: ds };
    }
    return found || null;
  }
  function adjust(q, track, img, w, h) {
    if (q.predicted || track.size < 46 || track.size > 180) return q;
    const b = {
      x: q.x,
      y: q.y + track.size * 0.42,
      h: track.size,
      w: 0.35 * track.size,
      cx: q.x,
      cy: q.y,
    };
    const p = refine(b, img, w, h, {
      green(x, y) {
        const i = 4 * ((y | 0) * w + (x | 0));
        return (
          img[i + 1] > 0.94 * img[i] &&
          img[i + 1] > img[i + 2] + 10 &&
          img[i] > img[i + 2] - 12
        );
      },
    });
    if (Math.hypot(p.cx - q.x, p.cy - q.y) > 0.19 * track.size) return q;
    return { ...q, x: p.cx, y: p.cy };
  }
  function candidates(catalog, year, clubs, number) {
    return [...new Set(clubs)].flatMap((club) =>
      (catalog?.clubs[year + club]?.[number] || []).map(
        ([name, role]) => club + " " + name + " (" + role + ")",
      ),
    );
  }
  function participants(match, db, results, catalog) {
    const row = db.snaps[match.index],
      team = db.teams[row[2]];
    return results.plays[match.index].slice(2, 4).flatMap((id, i) => {
      if (!id) return [];
      const person = catalog?.index[match.year + team + "-" + id];
      const label = i
        ? "Target"
        : row[14] === 2
          ? "Scrambler"
          : row[11]
            ? "Passer"
            : "Runner";
      return [
        label +
          " " +
          (person ? person[0] + " #" + person[2] : results.people[id]),
      ];
    });
  }
  function vote(p, digits, t) {
    if (!/^\d{1,2}$/.test(digits) || Number(digits) > 99) return false;
    if (
      p.lastDigits !== digits ||
      t - p.firstDigitTime > 1.8 ||
      t < p.digitTime
    ) {
      p.firstDigitTime = t;
      p.readCount = 1;
    } else if (t - p.digitTime < 0.2) return false;
    else p.readCount++;
    p.lastDigits = digits;
    p.digitTime = t;
    if (p.readCount < 3) return false;
    p.number = digits;
    return true;
  }
  function crop(c, p) {
    const size = p.size,
      w = 0.31 * size,
      h = 0.23 * size,
      x = p.x - w / 2,
      y = p.y + size * 0.115;
    if (x < 0 || y < 0 || x + w >= c.width || y + h >= c.height) return null;
    const canvas = document.createElement("canvas");
    canvas.width = 200;
    canvas.height = 156;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 200, 156);
    ctx.drawImage(c, x, y, w, h, 10, 10, 180, 136);
    const image = ctx.getImageData(10, 10, 180, 136),
      d = image.data;
    let avg = 0;
    for (let i = 0; i < d.length; i += 4) avg += d[i] + 2 * d[i + 1] + d[i + 2];
    avg /= d.length;
    for (let i = 0; i < d.length; i += 4) {
      const value = (d[i] + 2 * d[i + 1] + d[i + 2]) / 4;
      d[i] =
        d[i + 1] =
        d[i + 2] =
          avg > 135 ? 4 * (value - avg) + 208 : 4 * (avg - value) + 208;
    }
    ctx.putImageData(image, 10, 10);
    return canvas;
  }
  return { refine, resolve, adjust, candidates, participants, vote, crop };
})();
if (typeof module !== "undefined") module.exports = FilmIdentity;
