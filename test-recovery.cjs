// Playwright integration check for the selected left-side matchup. Feed the
// browser decoder's real frames into the same trackFrame and watch calls as
// live capture at 10 fps. Omit frames 66–78 and resume at frame 81.
// A normal recorded-file playback would attempt to seek back over this gap.
"use strict";
const { chromium } = require("playwright"),
  path = require("path"),
  assert = require("assert/strict");
(async () => {
  const b = await chromium.launch();
  try {
    const p = await b.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    if (!process.argv[2])
      await p.route("**/*", (r) => {
        const u = new URL(r.request().url());
        if (
          u.origin !== "https://localhost" ||
          !/^\/(?:(?:engine|clips)\/)?[a-zA-Z0-9_.-]+$/.test(u.pathname)
        )
          return r.abort();
        return r.fulfill({ path: path.join(__dirname, u.pathname) });
      });
    await p.goto(process.argv[2] || "https://localhost/film.html?clip=wide");
    await p.waitForFunction(
      () =>
        ready &&
        overheadView &&
        players.length === 22 &&
        typeof Overhead.follow === "function",
    );
    const data = await p.evaluate(async () => {
      pause();
      await seek(0);
      capture(0);
      const img = pixels(),
        boxes = Overhead.detect(img, raw.width, raw.height);
      for (let i = 0; i < players.length; i++) {
        const box = boxes[i],
          a = players[i];
        markHelmet(a, box.cx, box.cy, img);
      }
      Pick.focus(players[18]);
      const token = selected.ticket;
      mode = "track";
      cameraStart(img);
      const stats = [];
      for (let i = 3; i <= 150; i += 3) {
        if (i > 63 && i < 81) continue;
        await seek(i / 30);
        capture(i / 30);
        const rgba = pixels();
        if (cameraCut(rgba, stamp)) throw Error("unexpected cut");
        trackFrame(rgba, stamp, cameraFrame(rgba, stamp), players);
        AutoFilm.watch(rgba);
        if ([60, 81, 105, 120, 150].includes(i))
          stats.push([
            i,
            players.filter((a) => positionAt(a)).length,
            current()?.x,
            current()?.y,
            selected.ticket === token,
            !!current()?.recovered,
          ]);
      }
      pause();
      return stats;
    });
    console.log(data, errors);
    assert.deepEqual(errors, []);
    assert(data.every((d) => d[4]));
    assert(data[1][5]);
    assert(Math.hypot(data.at(-1)[2] - 437, data.at(-1)[3] - 85) < 14);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
