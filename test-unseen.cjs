"use strict";
// Compare the initial automatic scan and same-ID tracker to offline marks.
// Neither the references nor any future frame enters the detector.
const { chromium } = require("playwright");
const fs = require("node:fs"),
  path = require("node:path");
const marks = require("./broadcast-marks.json");
function score(log, [start, refs]) {
  const used = new Set(),
    tally = { hit: 0, total: 0, lateHit: 0, lateTotal: 0 };
  for (const [initial, ...checkpoints] of refs) {
    const distance = (p, q) => Math.hypot(q[0] - p[1], q[1] - p[2]);
    const p = log[0]
      .slice()
      .sort((a, b) => distance(a, initial) - distance(b, initial))[0];
    const found = p && distance(p, initial) <= 35 && !used.has(p[0]);
    if (found) used.add(p[0]);
    checkpoints.forEach((q, i) => {
      if (!q) return;
      const t = start + i * 0.5;
      const a = found && log[Math.round(t * 10)].find((r) => r[0] === p[0]);
      const ok = Number(!!a && distance(a, q) <= 18);
      tally.hit += ok;
      tally.total++;
      if (t > 4) {
        tally.lateHit += ok;
        tally.lateTotal++;
      }
    });
  }
  return tally;
}
async function track(page, file) {
  await page.route("**/duel.js*", async (r) => {
    const response = await r.fetch();
    const body = (await response.text()).replace(
      "new DuelOverlay(",
      "window.tracker = new DuelOverlay(",
    );
    await r.fulfill({ response, body });
  });
  await page.goto(
    (process.env.BASE_URL || "http://127.0.0.1:8411/") + "duel.html",
  );
  await page.waitForSelector("#rush:enabled");
  await page.setInputFiles("#local", file);
  await page.waitForFunction(() =>
    document.querySelector("#scan").textContent.includes("Check the read"),
  );
  return page.evaluate(async () => {
    const o = window.tracker;
    const log = [];
    const vid = document.createElement("video");
    vid.muted = true;
    await new Promise((ok, no) => {
      vid.onloadeddata = ok;
      vid.onerror = () => no(Error("Video failed"));
      vid.src = o.video.src;
    });
    function sample() {
      log.push(
        o.tracks
          .filter((p) => !p.predicted && !p.hidden)
          .map(({ id, x, y }) => [id, x, y]),
      );
    }
    sample();
    for (let i = 1; i <= 65; i++) {
      await new Promise((ok) => {
        vid.onseeked = ok;
        vid.currentTime = i / 10 + 0.006;
      });
      o.follow(o.pixels(o.capture(vid)).img, i / 10);
      sample();
    }
    return log;
  });
}
async function main() {
  if (!process.argv[2])
    throw Error("Supply the directory of 1080p broadcast clips");
  const clips =
    process.argv.length > 3 ? process.argv.slice(3) : Object.keys(marks);
  const b = await chromium.launch({ channel: "chrome" });
  const all = { hit: 0, total: 0, lateHit: 0, lateTotal: 0 };
  try {
    for (const key of clips) {
      const file = path.resolve(process.argv[2], key + "1080.mp4");
      if (!marks[key] || !fs.existsSync(file))
        throw Error("Missing marks or fixture for " + file);
      const page = await b.newPage();
      const log = await track(page, file);
      const tally = score(log, marks[key]);
      for (const col of Object.keys(all)) all[col] += tally[col];
      console.log(key, tally);
      await page.close();
    }
    console.log("Overall", all);
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
