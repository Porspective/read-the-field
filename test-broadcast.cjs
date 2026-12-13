// Run with Playwright installed and your own local PNG test frames.
// The production app never loads this file or the hand-marked landmarks.
"use strict";
const { chromium } = require("playwright");
const path = require("node:path");
const assert = require("node:assert/strict");
const files = process.argv[2];
if (!files)
  throw Error("Pass the local frame directory as the first argument.");
const times = [0.15, 1.3, 3.2, 5.6, 7.6, 9.5, 10.45, 11.5, 12.5];
// Expected game, play ID and approximate runner helmet positions on
// 576 by 324 contact sheets for the last four frames of each highlight.
const games = {
  bark: [
    "2024_09_JAX_PHI",
    936,
    [
      [284, 126],
      [303, 87],
      [234, 149],
      [238, 204],
    ],
  ],
  snow: [
    "2024_20_LA_PHI",
    3642,
    [
      [337, 98],
      [370, 88],
      [352, 91],
      [288, 97],
    ],
  ],
  ravens: [
    "2024_13_PHI_BAL",
    3628,
    [
      [289, 126],
      [282, 132],
      [300, 128],
      [278, 100],
    ],
  ],
  allen: [
    "2024_11_KC_BUF",
    4224,
    [
      [349, 120],
      [318, 138],
      [278, 131],
      [265, 128],
    ],
  ],
};
// Approximate visible helmet centers at 0.15 s on 720 x 405 contact sheets.
// Maximum bipartite matching prevents two boxes claiming the same reference.
const openings = {
  bark: [
    [120, 74],
    [233, 37],
    [253, 76],
    [240, 135],
    [268, 166],
    [142, 248],
    [388, 59],
    [389, 122],
    [374, 149],
    [371, 204],
    [445, 51],
    [480, 66],
    [441, 103],
    [431, 116],
    [410, 135],
    [436, 156],
    [453, 174],
    [405, 227],
    [576, 116],
    [578, 147],
  ],
  allen: [
    [147, 141],
    [333, 109],
    [343, 133],
    [339, 149],
    [338, 160],
    [398, 124],
    [407, 138],
    [419, 154],
    [395, 170],
    [392, 183],
    [387, 195],
    [471, 116],
    [450, 127],
    [453, 141],
    [451, 150],
    [458, 165],
    [470, 172],
    [508, 133],
    [577, 142],
    [589, 159],
  ],
  snow: [
    [277, 59],
    [241, 121],
    [270, 136],
    [269, 151],
    [290, 166],
    [270, 183],
    [233, 201],
    [262, 275],
    [156, 145],
    [133, 169],
    [321, 60],
    [313, 108],
    [309, 135],
    [318, 146],
    [314, 162],
    [316, 188],
    [308, 215],
    [311, 285],
    [425, 127],
    [440, 161],
    [434, 200],
  ],
  ravens: [
    [135, 137],
    [123, 189],
    [238, 254],
    [277, 106],
    [371, 78],
    [309, 153],
    [315, 176],
    [402, 154],
    [396, 168],
    [411, 189],
    [405, 196],
    [452, 83],
    [471, 110],
    [448, 151],
    [459, 158],
    [437, 174],
    [460, 181],
    [476, 202],
    [467, 259],
    [571, 151],
    [588, 165],
  ],
};
function hits(heads, refs) {
  const used = new Map();
  function place(i, seen) {
    const [x, y] = heads[i];
    for (const [j, [a, b]] of refs.entries()) {
      if (seen.has(j) || Math.hypot(x * 0.625 - a, y * 0.625 - b) > 16)
        continue;
      seen.add(j);
      if (!used.has(j) || place(used.get(j), seen)) {
        used.set(j, i);
        return true;
      }
    }
    return false;
  }
  heads.forEach((_, i) => place(i, new Set()));
  return used.size;
}

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (
        u.origin !== "https://localhost" ||
        !/^\/(?:(?:engine|clips)\/)?[a-zA-Z0-9_.-]+$/.test(u.pathname)
      )
        return r.abort();
      const f = u.pathname.slice(1);
      return r.fulfill({
        path: path.resolve(f.endsWith(".png") ? files : __dirname, f),
      });
    });
    await page.goto("https://localhost/film.html");
    await page.waitForFunction(() => ready);
    await page.evaluate(async () => {
      window.testWorker = new Worker("detector.js");
      window.gameDB = await (await fetch("snaps.json")).json();
      window.lookup = Scout.archive(
        gameDB,
        await (await fetch("results.json")).json(),
      );
    });
    let markers = 0,
      referenceHits = 0,
      boards = 0,
      coverage = 0,
      near = 0;
    for (const [name, [game, play, marks]] of Object.entries(games)) {
      for (const [i, t] of times.entries()) {
        const file = name + "-" + t + ".png";
        const { heads, matched } = await page.evaluate(
          async ({ file, early }) => {
            const c = document.createElement("canvas");
            c.width = 1152;
            c.height = 648;
            const g = c.getContext("2d", { willReadFrequently: true });
            const img = new Image();
            img.src = file;
            await img.decode();
            g.drawImage(img, 0, 0, c.width, c.height);
            const pix = g.getImageData(0, 0, c.width, c.height).data;
            const field = Vision.terrain(pix, c.width, c.height);
            let heads = [],
              matched = null;
            if (field) {
              const frame = await createImageBitmap(c);
              const boxes = await new Promise((resolve, reject) => {
                testWorker.onmessage = (e) =>
                  e.data.error
                    ? reject(Error(e.data.error))
                    : resolve(e.data.boxes);
                testWorker.onerror = () =>
                  reject(Error("Detector worker failed"));
                testWorker.postMessage({ frame, tiles: field.tiles }, [frame]);
              });
              heads = Vision.heads(
                Vision.onField(boxes, pix, c.width, c.height, field),
              ).map((h) => [h.cx, h.cy]);
            }
            if (early) {
              const text = await ScoreReader.read(ScoreReader.bands(c));
              const idx = lookup.find(Scout.parse(text, gameDB.teams));
              if (idx != null) {
                const row = gameDB.snaps[idx];
                matched = [gameDB.games[row[0]][0], row[1]];
              }
            }
            return { heads, matched };
          },
          { file, early: i < 3 },
        );
        if (heads.length) coverage++;
        if (i === 0) {
          const n = hits(heads, openings[name]);
          markers += heads.length;
          referenceHits += n;
          console.log(
            name,
            n,
            "of",
            openings[name].length,
            "reference helmets",
          );
        }
        let distance;
        if (i >= 5) {
          const [x, y] = marks[i - 5];
          distance = Math.min(
            ...heads.map(([a, b]) => Math.hypot(a - 2 * x, b - 2 * y)),
          );
          if (distance <= 20) near++;
        }
        if (matched && matched[0] === game && matched[1] === play) boards++;
        console.log(
          file,
          heads.length,
          matched || "-",
          distance === undefined ? "-" : Math.round(distance),
        );
      }
    }
    console.log({ boards, coverage, near, markers, referenceHits });
    assert.ok(referenceHits >= 45);
    assert.equal(boards, 12);
    assert.equal(coverage, 36);
    assert.ok(near >= 9);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
