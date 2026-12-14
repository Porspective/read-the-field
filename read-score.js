"use strict";
const ScoreReader = (() => {
  let loading = null;
  function engine() {
    if (!loading)
      loading = (async () => {
        const lib = document.createElement("script");
        lib.src = "engine/tesseract.min.js";
        await new Promise((ok, no) => {
          lib.onload = ok;
          lib.onerror = no;
          document.head.append(lib);
        });
        const path = new URL("engine/", document.baseURI).href;
        const worker = await Tesseract.createWorker("eng", 1, {
          workerPath: path + "worker.min.js",
          workerBlobURL: false,
          corePath: path + "tesseract-core-lstm.js",
          langPath: path.slice(0, -1),
          errorHandler: (e) => console.warn("Score reader", String(e)),
        });
        await worker.setParameters({
          tessedit_pageseg_mode: "11",
          preserve_interword_spaces: "1",
        });
        return worker;
      })();
    return loading;
  }
  // Position templates use reference pixels within a 16:9 picture. Each
  // rectangle contains a glyph group, excluding logos, records and play clocks.
  // Try a template only if the panel and its separators are actually visible.
  function broadcast(frame) {
    const w = frame.width,
      h = frame.height;
    if (w < 540 || w / h < 1.22 || w / h > 2.4) return null;
    const pw = Math.min(w, Math.round((h * 16) / 9)),
      ph = Math.min(h, Math.round((w * 9) / 16));
    const top = (h - ph) / 2,
      left = (w - pw) / 2;
    const raw = frame.getContext("2d", { willReadFrequently: true });
    function black(x, y, width, height) {
      const d = raw.getImageData(x, y, width, height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 16)
        if (d[i] + d[i + 1] + d[i + 2] < 75) n++;
      return n > (d.length / 16) * 0.88;
    }
    if (
      (top > 5 && !black(0, top * 0.5, w, 1)) ||
      (left > 5 && !black(left * 0.5, 0, 1, h))
    )
      return null;
    const c = document.createElement("canvas");
    c.width = 1280;
    c.height = 150;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(
      frame,
      left,
      top + (ph * 570) / 720,
      pw,
      (ph * 150) / 720,
      0,
      0,
      1280,
      150,
    );
    const rgba = ctx.getImageData(0, 0, 1280, 150).data;
    const lum = (x, y) => {
      const i = 4 * ((y - 570) * 1280 + x);
      return (rgba[i] + rgba[i + 1] * 2 + rgba[i + 2]) / 4;
    };
    function flat(x, y, r = 2) {
      let sum = 0;
      for (let i = -r; i <= r; i++)
        for (let j = -r; j <= r; j++) sum += lum(x + i, y + j);
      return sum / (2 * r + 1) ** 2;
    }
    const ribbon =
      [709, 761, 772, 851, 862, 898].filter((x) => flat(x, 639) < 95).length >=
        5 &&
      flat(921, 637) < 120 &&
      flat(1066, 637) < 120 &&
      flat(924, 616) > 132 &&
      flat(1066, 616) > 132;
    const center =
      [601, 679, 582].every((x) => flat(x, 644) < 110) &&
      flat(646, 621) > 86 &&
      flat(659, 657) < 110 &&
      flat(641, 610) < 105 &&
      flat(655, 662) < 110 &&
      flat(598, 632) < 112;
    // A stacked layout displays the team logos instead of abbreviations.
    // Leave both clubs unknown until the two scores and the game situation
    // can be matched uniquely or the viewer supplies them.
    const stacked =
      !ribbon &&
      !center &&
      [630, 640, 650].every((x) => flat(x, 628) < 82) &&
      flat(640, 667) < 85 &&
      flat(602, 662) < 110 &&
      [580, 587, 596, 603, 613].some((x) => flat(x, 612) > 128) &&
      [665, 675, 681, 690, 703].some((x) => flat(x, 610) > 128);
    const split =
      !ribbon &&
      !center &&
      !stacked &&
      [604, 656, 716].every((x) => flat(x, 632) > 158) &&
      flat(601, 668) < 100 &&
      flat(670, 668) < 100 &&
      flat(613, 653) > 120 &&
      flat(716, 653) > 120;
    const wide =
      !ribbon &&
      !center &&
      !stacked &&
      !split &&
      [815, 867, 972, 1058, 1242].every((x) => flat(x, 664) < 100) &&
      flat(980, 674, 0) > 136 &&
      flat(235, 678) > 140 &&
      flat(791, 679) > 140 &&
      flat(990, 696) < 110;
    if (!ribbon && !center && !stacked && !split && !wide) return null;
    const cells = wide
      ? [
          [434, 660, 495, 697],
          [529, 660, 591, 697],
          [810, 667, 829, 690],
          [873, 665, 966, 693],
          [1057, 665, 1245, 693],
        ]
      : split
        ? [
            [459, 632, 531, 678],
            [754, 632, 816, 678],
            [559, 664, 574, 681],
            [610, 661, 675, 683],
            [618, 631, 718, 659],
          ]
        : stacked
          ? [
              [568, 591, 628, 641],
              [653, 591, 715, 641],
              [481, 643, 500, 668],
              [544, 643, 597, 668],
              [673, 643, 764, 668],
            ]
          : ribbon
            ? [
                [295, 620, 366, 648],
                [418, 619, 468, 655],
                [528, 620, 600, 648],
                [648, 619, 700, 655],
                [715, 625, 733, 646],
                [772, 625, 850, 647],
                [921, 624, 1084, 649],
              ]
            : [
                [449, 634, 515, 660],
                [532, 628, 584, 669],
                [777, 634, 841, 660],
                [695, 628, 753, 669],
                [612, 659, 626, 677],
                [610, 635, 674, 655],
                [736, 674, 832, 696],
              ];
    const sheet = document.createElement("canvas");
    sheet.width = 1000;
    sheet.height = 185;
    const out = sheet.getContext("2d");
    out.fillStyle = "white";
    out.fillRect(0, 0, 1000, 185);
    const positions =
      stacked || split || wide
        ? [26, 230, 24, 142, 455]
        : [24, 285, 455, 720, 24, 130, 474];
    for (const [i, [x, y, x2, y2]] of cells.entries()) {
      let vals = [];
      for (let a = x; a < x2; a++)
        for (let b = y; b < y2; b++) vals.push(lum(a, b));
      vals.sort((a, b) => a - b);
      const lo = vals[Math.floor(vals.length * 0.06)],
        hi = vals[Math.floor(vals.length * 0.94)];
      const light =
        vals[Math.floor(vals.length * 0.49)] > 142 &&
        ((ribbon && i < 4) || (center && i === 2) || (split && i === 4));
      const threshold = (lo + hi) * 0.5;
      if (hi - lo < 28) continue;
      const width = Math.round(
        ((x2 - x) * (wide && i < 2 ? 37 : 60)) / (y2 - y),
      );
      const dst = out.createImageData(width, 60);
      for (let v = 0; v < 60; v++)
        for (let u = 0; u < width; u++) {
          const fx = x + ((x2 - x - 1) * u) / width,
            fy = y + ((y2 - y - 1) * v) / 60;
          const a = Math.floor(fx),
            b = Math.floor(fy),
            dx = fx - a,
            dy = fy - b;
          const l =
            (1 - dy) * ((1 - dx) * lum(a, b) + dx * lum(a + 1, b)) +
            dy * ((1 - dx) * lum(a, b + 1) + dx * lum(a + 1, b + 1));
          let z = (l - threshold) * (light ? 1 : -1) * 4 + 128;
          if (center && !ribbon && i === 6) {
            const bg = (1 - dy) * lum(x, b) + dy * lum(x, b + 1);
            z = 255 - (l - bg) * 7;
          }
          const k = 4 * (v * width + u);
          dst.data[k] = dst.data[k + 1] = dst.data[k + 2] = z;
          dst.data[k + 3] = 255;
        }
      out.putImageData(
        dst,
        positions[i],
        i < (stacked || split || wide ? 2 : 4) ? 14 : 106,
      );
    }
    sheet.line = true;
    sheet.layout =
      stacked || split || wide ? "stacked" : ribbon ? "ribbon" : "center";
    return sheet;
  }
  function bands(frame) {
    const board = broadcast(frame);
    if (board) {
      board.backup = generic(frame);
      return board;
    }
    return generic(frame);
  }
  function generic(frame) {
    const w = frame.width,
      h = frame.height,
      strip = Math.ceil(h * 0.22);
    // Look for long, flat horizontal bands. Isolating the text stops the
    // crowd and the field from breaking one scoreboard into unrelated words.
    const src = frame.getContext("2d", { willReadFrequently: true });
    const zones = [];
    for (const off of [h - strip, 0]) {
      const bytes = src.getImageData(0, off, w, strip).data;
      let start = null;
      for (let y = 0; y <= strip; y++) {
        let count = 0;
        if (y < strip)
          for (let x = 4; x < w; x += 3) {
            const a = 4 * (y * w + x),
              b = a - 16;
            if (
              Math.abs(bytes[a] - bytes[b]) +
                Math.abs(bytes[a + 1] - bytes[b + 1]) +
                Math.abs(bytes[a + 2] - bytes[b + 2]) <
              10
            )
              count++;
          }
        if (count > (w * 0.43) / 3) {
          if (start === null) start = y;
        } else if (start !== null) {
          if (y - start > h * 0.022) zones.push([start + off, y + off]);
          start = null;
        }
      }
    }
    const joined = [];
    for (const z of zones) {
      const prev = joined.at(-1);
      if (prev && z[0] > prev[1] && z[0] - prev[1] < h * 0.04) prev[1] = z[1];
      else joined.push(z);
    }
    const band = joined.find(([a, b]) => b - a >= h * 0.046 && b - a < h * 0.2);
    if (band) {
      const [a, b] = band;
      const bar = document.createElement("canvas");
      bar.width = Math.min(2100, Math.round(w * 1.65));
      bar.height = Math.round((bar.width * (b - a)) / w);
      const brush = bar.getContext("2d");
      brush.drawImage(frame, 0, a, w, b - a, 0, 0, bar.width, bar.height);
      const im = brush.getImageData(0, 0, bar.width, bar.height),
        d = im.data;
      for (let i = 0; i < d.length; i += 4)
        d[i] =
          d[i + 1] =
          d[i + 2] =
            d[i] + 2 * d[i + 1] + d[i + 2] > 700 ? 0 : 255;
      brush.putImageData(im, 0, 0);
      bar.line = true;
      return bar;
    }
    const c = document.createElement("canvas");
    c.width = Math.min(2100, Math.max(w, Math.round(1.7 * w)));
    const k = c.width / w;
    const hh = Math.ceil(strip * k);
    c.height = 2 * hh + 20;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "white";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(frame, 0, h - strip, w, strip, 0, 0, c.width, hh);
    g.drawImage(frame, 0, 0, w, strip, 0, hh + 20, c.width, hh);
    return c;
  }
  async function read(c) {
    const w = await engine();
    await w.setParameters({ tessedit_pageseg_mode: c.line ? "6" : "11" });
    const { data } = await w.recognize(c);
    if (c.layout) {
      // Quarter is a separate cell, immediately before the game clock.
      // If geometry was a false match, retry on the same captured image.
      // Never substitute words from a later frame.
      if (
        !/\d{1,2}\s*:\s*\d{2}/.test(data.text) &&
        !/[&]|AND/i.test(data.text) &&
        c.backup
      )
        return read(c.backup);
      let text = data.text;
      if (c.layout === "stacked")
        text = text
          .replace(/^\s*([1-4])\s+(\d{1,2})([0-5]\d)\s+/gm, "$1 $2:$3  ")
          .replace(/^\s*([1-4])\s+:(\d{2})/gm, "$1 0:$2")
          .replace(
            /(\d(?:st|nd|rd|th))\s*(?:sa|s|a)\s+(\d{1,2})\b/gi,
            "$1 & $2",
          )
          .replace(/^\s*(\d{1,2})\s+(\d{1,2})\s*$/m, "Scores $1 - $2\n");
      // On the low-contrast center layout an ampersand can merge into
      // the two-digit distance. Accept that repair only with an ordinal.
      if (c.layout === "center")
        text = text.replace(
          /\b([1-4])(?:5)?(st|nd|rd|th)\s+2(\d\d)\b/gi,
          "$1$2 & $3",
        );
      text = text
        .replace(/([A-Z]{2,3})[,.:](?=\s*\d)/g, "$1")
        .replace(/3R+([DO])(?=\s*&)/gi, "3RD");
      return text.replace(/^\s*([1-4])\s+(?=\d{1,2}\s*:)/gm, "Q$1 ");
    }
    return data.text;
  }
  // Serialize worker parameter changes so digit recognition never applies
  // the jersey format to a scoreboard or the reverse.
  let queue = Promise.resolve();
  function schedule(work) {
    const task = queue.then(work);
    queue = task.catch(() => {});
    return task;
  }
  function number(canvas) {
    return schedule(async () => {
      const worker = await engine();
      await worker.setParameters({ tessedit_pageseg_mode: "8" });
      const { data } = await worker.recognize(canvas);
      const s = data.text.trim();
      return data.confidence >= 80 && /^\d{1,2}$/.test(s) ? s : null;
    });
  }
  return { bands, read: (c) => schedule(() => read(c)), number };
})();
