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
    async function clickFilm(x, y) {
      const b = await page.locator("#view").boundingBox();
      const [u, v] = await page.evaluate(
        ([x, y]) => [
          ((x - crop.x) * crop.z) / raw.width,
          ((y - crop.y) * crop.z) / raw.height,
        ],
        [x, y],
      );
      await page.mouse.click(b.x + u * b.width, b.y + v * b.height);
    }
    await page.goto("https://localhost/index.html");
    await wait("buffalo");
    await model.locator("#app").waitFor();
    assert.equal(await model.locator("#distance").inputValue(), "1");
    await page.waitForFunction(() => players.length >= 3);
    // Stepping beyond the old display tolerance must create fresh points,
    // including when automatic rescans are off. Rewinding must preserve them.
    await page.click("#switchScan");
    for (let i = 1; i <= 12; i++) {
      await page.click("#forward");
      await page.waitForFunction(
        (i) => !v.seeking && stamp >= i / 30 - 0.002,
        i,
      );
      assert(
        await page.evaluate(
          () =>
            mode === "idle" &&
            current() &&
            Math.abs(current().t - stamp) < 0.002,
        ),
      );
    }
    assert(
      await page.evaluate(
        () =>
          selected.points.length === 13 &&
          players.filter((p) => positionAt(p)).length >= 6,
      ),
    );
    await page.click("#back");
    await page.waitForFunction(() => !v.seeking && stamp < 0.38);
    await page.click("#forward");
    await page.waitForFunction(() => !v.seeking && stamp > 0.39);
    assert.equal(await page.evaluate(() => selected.points.length), 13);
    console.log("12 paused frame advances, back and forward passed.");
    assert.deepEqual(
      await page.evaluate(() => {
        const a = {
          points: [
            { t: 0, x: 0, y: 0 },
            { t: 0.2, x: 10, y: 20 },
          ],
        };
        const p = positionAt(a, 0.1);
        a.points[1].segmentStart = true;
        return [
          p?.predicted,
          p?.x,
          p?.y,
          positionAt(a, 0.1),
          positionAt(a, 0.4),
        ];
      }),
      [true, 5, 10, null, null],
    );
    await page.click('[data-clip="buffalo"]');
    await wait("buffalo");
    const before = await page.evaluate(() =>
      players.map((p) => [positionAt(p).x, positionAt(p).y]),
    );
    await clickFilm(...before[2]);
    assert.equal(await page.innerText("#pickName"), "Track 3");
    assert.deepEqual(
      await page.evaluate(() =>
        players.map((p) => [positionAt(p).x, positionAt(p).y]),
      ),
      before,
    );
    await page.click("#onlyPick");
    assert(await page.isChecked("#solo"));
    await page.click("#onlyPick");
    await page.click("#follow");
    await page.click("#movePick");
    await clickFilm(before[2][0] - 12, before[2][1]);
    assert(await page.evaluate(() => current().manual));
    await page.click("#undoPick");
    assert.equal(await page.evaluate(() => current().x), before[2][0]);
    await page.click("#follow");
    await page.click("#switchScan");
    await page.click("#movePick");
    await clickFilm(552, 224);
    assert(await page.evaluate(() => current().manual));
    await page.click("#play");
    await page.waitForFunction(() => selected.points.length > 3);
    await page.click("#play");
    console.log(
      "Paused pick, zoom, solo, correction, undo and manual playback passed.",
    );
    await page.click('[data-clip="buffalo"]');
    await wait("buffalo");
    const keys = await page
      .locator("[data-clip]")
      .evaluateAll((bs) => bs.map((b) => b.dataset.clip));
    assert.deepEqual(keys, [
      "buffalo",
      "singletary",
      "naples",
      "series",
      "wide",
      "aerial",
      "bethel",
      "ridley",
      "saubert",
      "smu",
      "ucf",
    ]);
    for (const key of keys) {
      if (key !== "buffalo") await page.click('[data-clip="' + key + '"]');
      await wait(key);
      if (key === "wide" || key === "aerial") {
        assert.equal(
          await page.evaluate(() => players.length),
          key === "wide" ? 22 : 21,
        );
        assert(
          await page.evaluate(() =>
            players.every((a) => a.points[0].detected && !a.points[0].manual),
          ),
        );
      }
      if (key === "buffalo") await page.click('[data-choice="Run"]');
      else if (key !== "series") await page.click("#play");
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
    await page.click("#quickOpen");
    await page.click("#personal");
    await page.fill("#callName", "Test");
    await page.selectOption("#callDown", "3");
    await page.fill("#callYards", "8");
    await page.click('[data-look="1"]');
    assert.match(await page.innerText("#localPick"), /Dropback/);
    await page.click("#pin");
    await page.evaluate(() => move(1.3));
    await page.click("#wasRun");
    await page.evaluate(() => move(1.7));
    await page.click("#boardTitle");
    await page.click("#personal");
    assert.match(
      await page.innerText("#support"),
      /TEST logged 0 dropbacks in 1/,
    );
    await page.evaluate(() => move(0.6));
    assert.doesNotMatch(await page.innerText("#support"), /TEST logged/);
    await page.evaluate(() => move(1.7));
    await page.click("#undoCue");
    await page.click("#undoCue");
    await page.evaluate(() => move(0));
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
    // Test the crowded paused UI and prediction inputs with a constructed
    // side view. This exercises the controls separately from video detection.
    await page.setViewportSize({ width: 1250, height: 850 });
    await page.click("#switchScan");
    await page.evaluate(() => {
      startPlayers();
      const img = pixels();
      const points = [
        ...[120, 160, 200, 240, 280].map((y) => [450, y, 185]),
        [290, 200, 185],
        [280, 253, 185],
        [411, 48, 185],
        [412, 360, 185],
        [391, 418, 185],
        [410, 310, 185],
        ...[120, 160, 200, 240, 280].map((y) => [545, y, 64]),
        [640, 52, 64],
        [691, 160, 64],
        [675, 304, 64],
        [596, 389, 64],
        [818, 140, 64],
        [844, 370, 64],
      ];
      players = points.map(([x, y, light], i) => {
        const a = player("Track " + (i + 1), "", "", "", i);
        markHelmet(a, x, y, img);
        Object.assign(a.points[0], { height: 66, light });
        return a;
      });
      choose(players[0]);
    });
    assert.equal(await page.innerText("#coverage"), "22 / 22 tracked");
    assert(await page.isDisabled("#add"));
    await clickFilm(844, 370);
    assert.equal(await page.innerText("#pickName"), "Track 22");
    await page.click("#onlyPick");
    assert.equal(await page.innerText("#coverage"), "22 / 22 tracked");
    await page.click("#quickOpen");
    await page.click("#personal");
    await page.waitForFunction(() =>
      $("shapeHint").textContent.includes("22 tracks"),
    );
    assert.equal(
      await page.getAttribute('[data-look="1"]', "aria-pressed"),
      "true",
    );
    const shotgun = await page.innerText("#localPick");
    await page.click('[data-look="-1"]');
    assert.notEqual(await page.innerText("#localPick"), shotgun);
    await page.evaluate(() => {
      players[5].points[0].predicted = true;
      draw();
    });
    assert.equal(await page.innerText("#coverage"), "21 / 22 tracked");
    assert.equal(await page.evaluate(() => formationAt().gun), -1);
    console.log(
      "22 slots, Solo, estimated exclusion and alignment input passed.",
    );
    assert.deepEqual(errors, []);
    console.log("Film room checks passed.");
  } finally {
    await browser.close();
  }
})();
