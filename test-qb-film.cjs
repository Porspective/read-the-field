"use strict";
const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
const { FilmPlays, filmInputs } = require("./qb-film-data.js"),
  Q = require("./qb-model.js");
const model = Q.train(
  require("./qb-plays.json").filter((p) => p.q < 3),
  true,
);
const base = process.argv[2] || "http://127.0.0.1:8411/";
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const page = await b.newPage({
      viewport: { width: 1280, height: 900 },
      hasTouch: true,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const el = (s) => page.locator(s),
      fit = async () =>
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
    const wait = () => page.waitForSelector(".target:enabled");
    await page.goto(base + "qb.html");
    let score = 0;
    for (const [i, p] of FilmPlays.entries()) {
      const guess = model(filmInputs(p));
      assert.deepEqual(
        guess,
        model(filmInputs({ ...p, target: "", answer: -1, yards: 0 })),
      );
      await page.setViewportSize({
        width: [1280, 390, 851, 320, 990][i],
        height: 830,
      });
      await wait();
      await fit();
      const state = await el("video").evaluate((v) => [
        v.currentTime,
        v.paused,
      ]);
      assert(state[1] && Math.abs(state[0] - p.cut) < 0.025);
      assert.equal(await el(".target").count(), 3);
      assert.equal(await el(".answer").count(), 0);
      assert(await el("#coverageReport").isHidden());
      if (!i) {
        assert.equal(await el("#bounds, #edgeState").count(), 0);
        await el("#speed").tap();
        assert.equal(await el("video").evaluate((v) => v.playbackRate), 0.5);
        await el("#speed").tap();
        await el("#replay").tap();
        await wait();
        await page.keyboard.press("b");
      } else if (i === 1) {
        const [_, x, y] = p.options[p.answer],
          box = await el("#pitch").boundingBox();
        await page.touchscreen.tap(
          box.x + (x / 720) * box.width,
          box.y + (y / 405) * box.height,
        );
      } else if (i === 2) await el(".option").nth(p.answer).tap();
      else await el(".target").nth(p.answer).tap();
      await el("#result").waitFor();
      assert.equal(await el("#question").innerText(), p.target);
      assert.equal(
        await el("#coverageReport a").getAttribute("href"),
        "defense.html?clip=" + p.id,
      );
      score += +(p.answer === guess.choice);
      await page.keyboard.press("c");
      await fit();
      assert.equal(await el("#human").innerText(), String(i + 1));
      assert.equal(await el("#cpu").innerText(), String(score));
      await page.waitForFunction(
        (t) => document.querySelector("video").currentTime > t,
        p.cut + 0.35,
      );
      if (i === 0) {
        await page.waitForSelector(".target.answer"); // full clip ends back on the annotated read
        await el("#replay").tap();
        await page.waitForFunction(
          () => document.querySelector("video").currentTime < 1,
        );
      }
      if (i < 3) {
        await el("#readAgain").tap();
        await page.waitForSelector(".target.answer");
      }
      await el("#next").tap();
    }
    await wait();
    assert.equal(await el("#human").innerText(), "0");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.route("**/clips/qb/la.mp4", (r) => r.abort(), { times: 1 });
    await page.reload();
    await el("#resume").waitFor();
    await el("#resume").tap();
    await wait();
    assert(await el("video").evaluate((v) => v.paused));
    await el(".target").first().tap();
    assert(await el("video").evaluate((v) => v.paused));
    await el("#replay").tap();
    await el("#readAgain").tap();
    await page.waitForSelector(".target.answer");
    assert.deepEqual(errors, []);
    console.log(
      "All five freezes, taps, scoring, controls, restart, recovery and reduced motion passed.",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
