"use strict";
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1360, height: 930 },
    });
    if (process.argv[2]) page.setDefaultTimeout(120000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    if (!process.argv[2])
      await page.route("**/*", (r) => {
        const u = new URL(r.request().url());
        if (
          u.origin !== "https://localhost" ||
          !/^\/(?:(?:engine|clips)\/)?[a-zA-Z0-9_.-]+$/.test(u.pathname)
        )
          return r.abort();
        return r.fulfill({ path: path.join(__dirname, u.pathname) });
      });
    await page.goto(
      process.argv[2] || "https://localhost/film.html?clip=series",
    );
    await page.waitForFunction(() => ready && mode === "track" && stamp > 0);
    await page.waitForFunction(() => v.ended, null, { timeout: 70000 });
    const result = await page.evaluate(() => ({
      rows: GameRoom.rows.map((r) => [
        r.start,
        r.end,
        r.call,
        r.outcome,
        r.players,
        r.asOf,
      ]),
      duplicates: GameRoom.duplicates,
    }));
    console.log(result);
    assert.equal(result.rows.length, 2);
    assert.equal(result.duplicates, 1);
    assert(Math.abs(result.rows[0][0] - 2.6) < 0.8);
    assert(Math.abs(result.rows[1][0] - 11.55) < 0.8);
    assert(
      result.rows.every(
        ([start, end, , , n, asOf]) => asOf < start && end > start && n >= 16,
      ),
    );
    const download = page.waitForEvent("download");
    await page.click("#gameExport");
    const archive = JSON.parse(
      fs.readFileSync(await (await download).path(), "utf8"),
    );
    assert.equal(archive.plays.length, 2);
    assert(
      archive.plays.every(
        (r) => !r.prints && r.paths.some((path) => path.xy.length > 5),
      ),
    );
    await page.fill("#gameSearch", "0:0" + Math.floor(result.rows[0][0]));
    assert.equal(await page.locator("#gameRows button").count(), 1);
    await page.locator("#gameRows button").click();
    await page.waitForFunction(
      () => mode === "idle" && stamp < 3 && !v.seeking,
    );
    await page.waitForFunction(
      () => document.querySelector("#routeSeek").value === "0",
    );
    const preview = await page.locator("#routeSeek").evaluate((el) => {
      const thumb = () => document.querySelector("#routeMap").toDataURL();
      const before = thumb();
      el.value = "1.2";
      el.dispatchEvent(new Event("input"));
      const changed = thumb() !== before;
      el.dispatchEvent(new Event("change"));
      return changed;
    });
    assert.ok(preview);
    await page.waitForFunction(
      (start) => Math.abs(stamp - start - 1.2) < 0.06 && !v.seeking,
      result.rows[0][0],
    );
    if (process.env.QA_DIR) {
      await page.waitForTimeout(100);
      await page
        .locator("#routeDetail")
        .screenshot({ path: path.join(process.env.QA_DIR, "routes.png") });
    }
    await page.fill("#gameSearch", "");
    for (const width of [1360, 740, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    await page.reload();
    await page.waitForFunction(
      () => ready && GameRoom.rows.length === 2 && stamp < 2,
    );
    await page.setInputFiles(
      "#file",
      path.join(__dirname, "clips", "series.webm"),
    );
    await page.waitForFunction(
      () =>
        ready &&
        !FilmLibrary.current &&
        overheadView &&
        GameRoom.rows.length === 2 &&
        mode === "track",
    );
    assert.deepEqual(errors, []);
    console.log(
      "Automatic playback, snap log, replay exclusion, export, search, seek, layout, persistence and upload passed.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
