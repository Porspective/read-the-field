"use strict";
const ReceiverScan = (() => {
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  function seek(v, t, signal) {
    signal.throwIfAborted();
    if (!v.seeking && v.readyState >= 2 && Math.abs(v.currentTime - t) < 0.002)
      return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => done(Error("Couldn't seek this file. Try a shorter MP4.")),
        8000,
      );
      function done(err) {
        clearTimeout(timer);
        v.removeEventListener("seeked", finish);
        v.removeEventListener("error", fail);
        signal.removeEventListener("abort", fail);
        err ? reject(err) : resolve();
      }
      const finish = () => done(),
        fail = () => done(Error("Couldn’t read this video."));
      signal.addEventListener("abort", fail);
      v.addEventListener("error", fail);
      v.addEventListener("seeked", finish);
      v.currentTime = t;
    });
  }
  function canvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c.getContext("2d", { willReadFrequently: true });
  }
  async function motion(v, signal) {
    const g = canvas(192, 108),
      levels = [];
    let last;
    for (let t = 0.012; t < Math.min(10, v.duration - 0.42); t += 0.16) {
      await seek(v, t, signal);
      g.drawImage(v, 0, 0, 192, 108);
      const data = g.getImageData(0, 0, 192, 108).data;
      // Compare after compensating for a small camera pan. A single flash or
      // a receiver in motion should not trigger the snap.
      const l = new Uint8Array(192 * 108);
      for (let j = 0; j < l.length; j++)
        l[j] = (data[j * 4] + 2 * data[j * 4 + 1] + data[j * 4 + 2]) / 4;
      if (last) {
        let best = Infinity;
        for (let y = -3; y <= 3; y++)
          for (let x = -6; x <= 6; x++) {
            let n = 0;
            for (let j = 192 * 14; j < 192 * 87; j++)
              if (Math.abs(l[j] - last[j + x + y * 192]) > 45) n++;
            best = Math.min(best, n);
          }
        levels.push(best / 14);
        if (levels.at(-1) > 56 && levels.at(-2) > 54) return t - 0.27;
      }
      last = l;
    }
    throw Error(
      "No clear snap in the first few seconds. Move Freeze to just before the throw and select Rescan.",
    );
  }
  async function detect(v, t, worker, signal, detail = true) {
    await seek(v, t, signal);
    const s = Math.min(1, 1152 / v.videoWidth, 850 / v.videoHeight),
      w = Math.round(s * v.videoWidth),
      h = Math.round(s * v.videoHeight),
      g = canvas(w, h);
    g.drawImage(v, 0, 0, w, h);
    const img = g.getImageData(0, 0, w, h).data,
      field = Vision.terrain(img, w, h, true);
    if (!field) return { boxes: [], w, h };
    const extra = [];
    if (detail && !field.snow && w >= 900 && h > 0.45 * w) {
      const side = Math.round(w * 0.26);
      for (const band of [0.08, 0.26])
        for (let j = 0; j < 7; j++)
          extra.push([
            Math.round((j * (w - side)) / 6),
            Math.round(h * band),
            side,
            false,
          ]);
    }
    const frame = await createImageBitmap(g.canvas);
    signal.throwIfAborted();
    const boxes = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(null), 30000);
      function finish(data) {
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
        if (data?.boxes) resolve(data.boxes);
        else
          reject(
            Error("Detector unavailable. Check your connection and try again."),
          );
      }
      const abort = () => finish(null);
      signal.addEventListener("abort", abort);
      worker.onerror = abort;
      worker.onmessage = ({ data }) => finish(data);
      worker.postMessage({ frame, tiles: field.tiles, extra }, [frame]);
    });
    const players = Vision.heads(
      Vision.onField(boxes, img, w, h, field, true),
      true,
    ).map((b) => FilmIdentity.refine(b, img, w, h, field));
    // Keep well-supported bodies over a painted logo or in deep shade.
    if (!field.snow && field.high - field.low > h * 0.32)
      for (const b of boxes) {
        if (
          b.score < 0.37 ||
          b.x < w * 0.04 ||
          b.x > w * 0.96 ||
          b.h < w * 0.04 ||
          b.h > w * 0.135 ||
          b.w > b.h * 0.94 ||
          b.y < Math.max(h * 0.16, field.low + b.h * 0.5) ||
          b.y > h * 0.78 ||
          b.y > field.high + b.h * 0.45 ||
          players.some((a) => Math.hypot(a.x - b.x, a.y - b.y) < 0.35 * b.h)
        )
          continue;
        players.push(
          FilmIdentity.refine(
            { ...b, cx: b.x, cy: b.y - b.h * 0.4, foot: b.y + b.h * 0.5 },
            img,
            w,
            h,
            field,
          ),
        );
      }
    for (const p of players) {
      let white = 0,
        dark = 0,
        blue = 0,
        total = 0;
      for (let y = Math.floor(p.y - 0.345 * p.h); y < p.y - 0.073 * p.h; y++)
        for (let x = Math.floor(p.x - 0.3 * p.w); x < p.x + 0.3 * p.w; x++) {
          if (field.green(x, y)) continue;
          const i = 4 * (y * w + x),
            r = img[i],
            g = img[i + 1],
            b = img[i + 2],
            l = (r + g * 2 + b) / 4;
          const sat = Math.max(r, g, b) - Math.min(r, g, b);
          total++;
          if (b - r > 36 && b - g > 20) blue++;
          if (l > 146 && sat < 58) white++;
          if (l < 96 || sat > 65) dark++;
        }
      p.kit =
        white / (white + dark + 1) - Math.min(0.42, (1.5 * blue) / (total + 1));
      // Yellow helmets and pants should not get classified as white jerseys.
      let gold = 0;
      for (
        let y = Math.max(0, Math.floor(p.y - 0.5 * p.h));
        y < p.y + 0.25 * p.h;
        y += 2
      )
        for (
          let x = Math.floor(p.x - 0.43 * p.w);
          x < p.x + 0.43 * p.w;
          x += 2
        ) {
          const i = 4 * (y * w + x);

          if (
            img[i] > 183 &&
            img[i + 1] > 100 &&
            img[i] > img[i + 1] * 1.14 &&
            img[i + 2] < 94
          )
            gold++;
        }
      p.gold = (gold * 4) / (p.h * p.w);
      p.kit -= Math.min(0.32, (10 * gold) / (p.h * p.w));
    }
    return {
      w,
      h,
      boxes: players,
      lines: stripes(img, w, h),
      board: detail ? null : g.canvas,
    };
  }
  // Fit long yard stripes independently of the players. Each row votes
  // once for a stripe center. Yellow paint can also indicate downfield.
  function stripes(img, w, h) {
    const points = [[], []],
      lines = [];
    for (let y = Math.floor(0.09 * h); y < 0.84 * h; y += 3) {
      let begin = 0,
        kind = -1;
      for (let x = 0; x < w; x += 2) {
        const i = (y * w + x) * 4,
          r = img[i],
          g = img[i + 1],
          b = img[i + 2];
        const c =
          r > 142 && g > 120 && r > b + 64 && g > b + 48 && r > g * 0.97
            ? 1
            : Math.min(r, g, b) > 141 &&
                Math.max(r, g, b) - Math.min(r, g, b) < 52
              ? 0
              : -1;
        if (c !== kind) {
          if (kind >= 0 && x - begin < w * 0.018)
            points[kind].push([(x + begin) * 0.5, y - h * 0.5]);
          begin = x;
          kind = c;
        }
      }
    }
    for (let k = 0; k < 2; k++) {
      const step = Math.max(3, w * 0.006),
        bins = new Uint16Array(Math.ceil((2 * w) / step) + 2);
      const peaks = [];
      for (let j = -50; j <= 50; j++) {
        bins.fill(0);
        for (const [x, y] of points[k])
          bins[Math.floor((x - y * j * 0.02 + w * 0.5) / step)]++;
        for (let i = 1; i < bins.length - 1; i++) {
          const n = bins[i] + bins[i + 1];
          if (n > h * 0.075)
            peaks.push({ x: (i + 1) * step - w * 0.5, s: j * 0.02, n, k });
        }
      }
      for (const a of peaks.sort((a, b) => b.n - a.n)) {
        if (
          a.x > 0 &&
          a.x < w &&
          !lines.some((b) => b.k === k && Math.abs(a.x - b.x) < 0.085 * w)
        )
          lines.push(a);
      }
    }
    return lines;
  }
  const median = (a) =>
    a.slice().sort((a, b) => a - b)[Math.floor(a.length / 2)];
  function measure({ boxes, w, h, lines = [] }) {
    const H = median(boxes.map((b) => b.h));
    if (!H || H > w * 0.15)
      throw Error("Try a wider view with the line and both teams visible.");
    const team = [];
    for (const p of [...boxes].sort((a, b) => b.h - a.h)) {
      if (
        p.foot < h * 0.14 ||
        p.foot > h * 0.94 ||
        p.h < 0.57 * H ||
        p.h > 1.72 * H ||
        team.some((q) => Math.hypot(q.x - p.x, q.foot - p.foot) < 0.42 * H)
      )
        continue;
      team.push({ ...p });
    }
    if (team.length < 6)
      throw Error("Too few players in view. Try a wider shot.");
    // Nearby stripes converge in perspective. Use a robust estimate at midfield.
    const angle = lines
      .filter((a) => a.n >= h * 0.1)
      .map((a) => a.s - 1.15 * (a.x / w - 0.5));
    const slope = clamp(median(angle) || 0, -0.98, 0.98);
    for (const p of team) p.u = p.x - (p.foot - h * 0.5) * slope;
    // The earlier frame may contain only one jersey color. Fall back to the densest group.
    const mass = (p) =>
      team.reduce(
        (n, q) =>
          n +
          Math.exp(
            -0.5 * (((p.u - q.u) / H) ** 2 + ((p.foot - q.foot) / H) ** 2),
          ),
        0,
      );
    const center = team
      .map((p) => [mass(p), p])
      .sort((a, b) => b[0] - a[0])[0][1];
    const line = team.filter(
      (p) =>
        Math.abs(p.u - center.u) < H * 1.42 &&
        Math.abs(p.foot - center.foot) < H * 1.48,
    );
    const mid = median(line.map((p) => p.u));
    return { team, mid, H, slope, lines, w, h };
  }
  function infer({ before, now, cut }, direction = 0, jersey = 0) {
    const a = measure(before),
      b = measure(now);
    const kits = [...a.team, ...b.team].map((p) => p.kit);
    let lo = Math.min(...kits),
      hi = Math.max(...kits);
    for (let i = 0; i < 8; i++) {
      const split = (hi + lo) / 2;
      lo = median(kits.filter((k) => k <= split));
      hi = median(kits.filter((k) => k > split));
    }
    if (!(hi - lo > 0.19))
      throw Error("Can’t separate the jerseys. Try a clearer view.");
    const split = (hi + lo) * 0.5;
    // Fit a line separating the two jersey groups in the earlier frame.
    // Nearby opposite jerseys are stronger evidence than a cluster of DBs.
    let fit = -Infinity;
    for (const p of a.team)
      for (const q of a.team) {
        if (p.u >= q.u || p.kit >= split === q.kit >= split) continue;
        const x = (p.u + q.u) / 2,
          sgn = Math.sign(q.kit - p.kit);
        let quality = 0;
        for (const r of a.team) {
          const match = sgn * Math.sign(r.kit - split) * Math.sign(r.u - x);
          quality +=
            match * clamp(Math.abs(r.kit - split) * 6, 0.25, 1) +
            0.32 * Math.exp(-Math.abs(r.u - x) / a.H);
        }
        if (quality > fit) {
          fit = quality;
          a.mid = x;
        }
      }
    // Defensive backs spread deeper than a QB and a back. Prefer the
    // direction of a distinct first-down stripe when the evidence is close.
    let depth = 0,
      uniform = 0;
    for (const p of a.team) {
      const d = (p.u - a.mid) / a.H;
      depth +=
        Math.sign(d) *
        (Math.max(0, Math.abs(d) - 1.45) + 1.4 * Number(Math.abs(d) > 1.65));
      uniform += clamp(d, -1, 1) * clamp((p.kit - split) * 4, -1, 1);
    }
    const stripe = a.lines.find((x) => x.k && x.n > a.h * 0.094);
    if (stripe && Math.abs(stripe.x - a.mid) > a.H * 0.73)
      depth += 5 * Math.sign(stripe.x - a.mid);
    // When the formation is cropped, compare isolated central backs on
    // each side of the pocket. A deep safety often sits high in the frame.
    if (Math.abs(depth) < 6) {
      const central = (sign) =>
        Math.min(
          1,
          ...b.team
            .filter(
              (p) => (sign * (p.u - a.mid)) / b.H > 1.65 && p.h > 0.8 * b.H,
            )
            .map((p) => Math.abs(p.foot - b.h * 0.5) / b.H),
        );
      depth += 10 * (central(1) - central(-1));
    }
    if (!direction && Math.abs(depth) < 0.3)
      throw Error("Direction is unclear. Choose left or right to continue.");
    const dir = direction || Math.sign(depth) || 1;
    const light = jersey ? jersey === 1 : uniform * dir < 0;
    // When a larger box overlaps a detection of the same body,
    // use jersey evidence from the tighter crop to resolve mixed colors.
    for (const p of b.team) {
      if (Math.abs(p.kit - split) > 0.1) continue;
      const head = now.boxes.find(
        (q) =>
          q.h < p.h * 0.7 &&
          q.h > p.h * 0.4 &&
          q.score > 0.6 &&
          Math.hypot(p.x - q.x, p.y - q.y) < 0.31 * p.h,
      );
      if (head) p.kit = (p.kit + head.kit) / 2;
    }
    const offense = (p) => p.kit >= split === light;
    const { H, w, h, slope } = b;
    let mid = (a.mid * w) / a.w,
      y = h * 0.5;
    const clusterY = a.team
      .filter((p) => Math.abs(p.u - a.mid) < 1.25 * a.H)
      .map((p) => p.foot);
    if (clusterY.length > 2)
      y = clamp((median(clusterY) * h) / a.h, h * 0.46, h * 0.54);
    const attackers = b.team.filter(offense),
      defense = b.team.filter((p) => !offense(p));
    const forward = (p) => (dir * (p.u - mid)) / H;
    const width = (p) => Math.abs(p.foot - y) / H;
    // Prefer a full-height back near the center and behind the line. The
    // camera can follow the QB, so cap the reward for being deep.
    const qScore = (p) =>
      Math.max(-3.4, forward(p)) +
      (1.5 * Math.abs(p.foot - h * 0.5)) / H +
      0.5 * width(p) +
      Math.max(0, 1.24 - p.h / H) * 4;
    const qb = attackers
      .filter((p) => forward(p) < -0.3 && width(p) < 1.5)
      .sort((p, q) => qScore(p) - qScore(q))[0];
    if (!qb || defense.length < 2 || (Math.abs(uniform) < 1 && !jersey))
      throw Error(
        "Couldn’t find a pocket. Check the direction or try another frame.",
      );
    y = qb.foot;
    const pocket = b.team.filter(
      (p) =>
        width(p) < 1.18 &&
        (dir * (p.u - qb.u)) / H > 1 &&
        (dir * (p.u - qb.u)) / H < 3.55,
    );
    mid =
      qb.u +
      dir *
        H *
        clamp(
          median(pocket.map((p) => (dir * (p.u - qb.u)) / H)) || 2.3,
          1.75,
          2.65,
        );
    // Ignore the pocket, retain split receivers, downfield routes and
    // possible checkdowns. These are visual candidates only.
    const routes = attackers
      .filter((p) => {
        if (
          p === qb ||
          p.h < 0.59 * H ||
          (light && p.gold > 0.021) ||
          (forward(p) > 5.8 && Math.abs(p.kit - split) < 0.14) ||
          (p.score < 0.58 && p.foot > 0.65 * h && forward(p) < 0.3)
        )
          return false;
        const d = forward(p),
          wide = width(p);
        return (
          d > 0.92 ||
          (wide > 1.26 && d > -0.5) ||
          (d < -1.5 && wide > 0.41 && Math.abs(d - forward(qb)) < 1.6)
        );
      })
      .sort(
        (p, q) =>
          Math.min(forward(q), 3) +
          width(q) -
          Math.min(forward(p), 3) -
          width(p),
      );
    const targets = [];
    for (const p of routes) {
      if (
        targets.length < 5 &&
        !targets.some((q) => Math.hypot(q.x - p.x, q.foot - p.foot) < 0.64 * H)
      )
        targets.push(p);
    }
    if (targets.length < 2)
      throw Error(
        "Fewer than two clear routes. Try a nearby frame or check the offense.",
      );
    targets.sort((p, q) => p.foot - q.foot);
    // Match the letterboxed 720 by 405 overlay, including portrait crops.
    const scale = Math.min(720 / w, 405 / h),
      X = (x) => 360 + (x - w / 2) * scale,
      Y = (y) => 202.5 + (y - h / 2) * scale;
    const foot = (p) => [X(p.x), Y(p.foot)];
    const options = targets.map((p, i) => [
      i === 0
        ? "Far side"
        : i === targets.length - 1
          ? "Near side"
          : targets.length === 3
            ? "Inside"
            : "Inside " + i,
      X(p.cx),
      Y(p.cy),
      ...foot(p),
    ]);
    return {
      dir,
      light,
      cut,
      passer: foot(qb),
      scale: [dir * H * scale * 0.53, H * scale * 0.2, slope],
      coverage: defense.map(foot),
      options,
    };
  }
  async function scan(v, time, signal, progress) {
    const auto = time == null;
    const cut = auto
      ? Math.min(v.duration - 0.32, (await motion(v, signal)) + 1.02)
      : time;
    signal.throwIfAborted();
    const early = Math.max(0.01, cut - 1.57);
    progress("Reading the formation…", early);
    if (!window.Worker || !window.OffscreenCanvas || !window.createImageBitmap)
      throw Error(
        "Use a recent browser with video analysis support, such as Chrome.",
      );
    const worker = new Worker("detector.js?v=4");
    try {
      const before = await detect(v, early, worker, signal, false);
      progress("Finding routes…", cut);
      const now = await detect(v, cut, worker, signal);
      return { before, now, cut };
    } finally {
      worker.terminate();
    }
  }
  return { scan, infer };
})();
if (typeof module !== "undefined") module.exports = ReceiverScan;
