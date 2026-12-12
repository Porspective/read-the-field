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
  function bands(frame) {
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
    return data.text;
  }
  return { bands, read };
})();
