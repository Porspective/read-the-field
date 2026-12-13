"use strict";
const { chromium } = require("playwright");
const path = require("node:path");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (
        u.origin !== "https://localhost" ||
        !/^\/(?:(?:engine|clips)\/)?[a-zA-Z0-9_.-]+$/.test(u.pathname)
      )
        return r.abort();
      return r.fulfill({ path: path.resolve(__dirname, u.pathname.slice(1)) });
    });
    const wait = (n) =>
      page.waitForFunction(
        (n) => ready && FilmLibrary.current?.key === n && count() > 0,
        n,
      );
    const model = page.locator("#modelSlot");
    await page.goto("https://localhost/index.html");
    await wait("buffalo");
    await model.locator("#app").waitFor();
    assert.equal(await model.locator("#distance").inputValue(), "1");
    const keys = await page
      .locator("[data-clip]")
      .evaluateAll((bs) => bs.map((b) => b.dataset.clip));
    assert.deepEqual(keys, [
      "buffalo",
      "bethel",
      "ridley",
      "saubert",
      "smu",
      "ucf",
    ]);
    for (const key of keys) {
      if (key !== "buffalo") await page.click('[data-clip="' + key + '"]');
      await wait(key);
      if (key === "buffalo") await page.click('[data-choice="Run"]');
      else await page.click("#play");
      await page.waitForFunction(() =>
        players.some((a) => a.points.length > 3),
      );
      await page.evaluate(() => pause());
      if (key === "buffalo") {
        await page.evaluate(() => move(9.4));
        assert.match(await page.innerText("#yourPick"), /Correct/);
        assert.match(await page.innerText("#cueDetail"), /missed direction/);
        await page.evaluate(() => move(0));
        assert.doesNotMatch(await page.innerText("#yourPick"), /Correct/);
      }
      console.log(key, "tracked");
    }
    await page.click('[data-clip="buffalo"]');
    await wait("buffalo");
    await model.locator("#distance").fill("3");
    await model.locator("#attach").click();
    assert.match(await page.innerText("#cueTitle"), /4th & 3/);
    await page.click("#undoCue");
    await model.locator("#challenge").click();
    await model.locator('[data-guess="1"]').click();
    await model.locator("#next").click();
    await model.locator("#exit").click();
    await page.goto("https://localhost/predict.html");
    await page.waitForURL("**/film.html**#predict");
    await model.locator("#app").waitFor();
    await wait("buffalo");
    for (const width of [1024, 820, 390, 320]) {
      await page.setViewportSize({ width, height: 880 });
      assert(
        await page.evaluate(
          () => innerWidth >= document.documentElement.scrollWidth,
        ),
      );
    }
    assert.deepEqual(errors, []);
    console.log("Film room checks passed.");
  } finally {
    await browser.close();
  }
})();
