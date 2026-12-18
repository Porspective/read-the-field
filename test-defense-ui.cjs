"use strict";
const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
const { clips, spots, rules } = require("./defense-data.js");
const { names, basic } = require("./coverage.js");
const base = process.argv[2] || "http://127.0.0.1:8411/";
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({
      hasTouch: true,
      viewport: { width: 1280, height: 880 },
    });
    const el = (s) => p.locator(s),
      tap = (s) => p.tap(s),
      visible = (s) => p.waitForSelector(s),
      txt = (s) => el(s).innerText();
    const fit = async () =>
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "overflow",
      );
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(20000);
    const select = async (c, miss = false) => {
      const j = c.options.indexOf(c.code);
      await el(".choice")
        .nth((j + Number(miss)) % 3)
        .tap();
      await visible("[data-spot]");
      await p.waitForTimeout(370);
      assert.equal(await el("[data-spot]").count(), 3);
      assert((await el("#step").textContent()).includes(names[c.code]));
      await fit();
      if (await p.evaluate(() => innerWidth <= 865))
        assert(
          await el("#screen").evaluate(
            (s) => s.getBoundingClientRect().top >= -1,
          ),
          "board got cut off",
        );
    };
    const solve = async (c, miss = false) => {
      const job = rules[c.code].jobs[c.job],
        key = spots[job[3][Number(miss)]][2];
      const labels = await el(".job span").allInnerTexts();
      const i = labels.indexOf(key);
      assert(i >= 0);
      if (c.id === "la") await p.keyboard.press("abc"[i]);
      else if (c.id === "mia") await el(".job").nth(i).tap();
      else await tap('[data-spot="' + i + '"]');
      await visible("#result");
      assert.equal(await txt("#question"), spots[job[3][0]][2]);
      assert((await txt("#result")).includes(c.finish));
      assert.equal(
        await el("#flip").getAttribute("href"),
        "qb.html?clip=" + c.id,
      );
      await visible("#trends");
      await visible("#facts");
      await p.waitForTimeout(100);
      if (await p.evaluate(() => innerWidth <= 865)) {
        assert(
          await el("#screen").evaluate(
            (s) => s.getBoundingClientRect().top >= -1,
          ),
          "Charted stats scrolled the solved board offscreen",
        );
      }
      assert.equal(await txt("#pressure"), c.id === "mia" ? "Yes" : "No");
      assert.match(await txt("#duration"), / s$/);
      await fit();
    };
    await p.goto(base + "defense.html");
    for (const [i, c] of clips.entries()) {
      await p.setViewportSize({
        width: [390, 320, 865, 875, 1330][i],
        height: 844,
      });
      await visible("#ink ellipse");
      await fit();
      assert.equal(await el("#ink ellipse").count(), c.late.length * 2);
      assert(await el("#boardTab").isHidden());
      assert(await el("#trends").isHidden());
      assert(await el("#facts").isHidden());
      assert.equal(await el(".choice").count(), 3);
      assert((await txt("#matchup")).includes(c.def));
      assert(
        await el("#film").evaluate(
          (v, t) => v.paused && Math.abs(v.currentTime - t) < 0.03,
          c.cut,
        ),
      );
      if (i === 0) {
        assert(
          await el(".choice")
            .last()
            .evaluate((b) => b.getBoundingClientRect().bottom < innerHeight),
        );
        await tap("#marks");
        assert.equal(await el("#ink ellipse").count(), 0);
        await tap("#marks");
        await tap("#before");
        await p.waitForFunction(
          () =>
            Math.abs(document.querySelector("video").currentTime - 0.25) < 0.01,
        );
        await tap("#slow");
        assert.equal(await el("#film").evaluate((v) => v.playbackRate), 0.5);
        await tap("#slow");
        await tap("#play");
        await p.waitForFunction(() => !document.querySelector("video").paused);
        await p.waitForFunction(() => document.querySelector("video").paused);
        await visible("#ink ellipse");
        assert(
          await el("#film").evaluate(
            (v, t) => v.paused && Math.abs(v.currentTime - t) < 0.03,
            c.cut,
          ),
        );
        await tap("#hint summary");
        assert.equal(await txt("#hintText"), c.hint);
      }
      await select(c, i === 1);
      await solve(c, i === 1);
      if (i === 0) {
        assert.match(await txt("#trendTitle"), /0 of 12 /);
        await tap("#trends summary");
        assert.equal(
          await el("#distribution b").evaluateAll((bs) =>
            bs.reduce((n, b) => n + Number(b.innerText), 0),
          ),
          12,
        );
        await p.waitForFunction(
          (t) => document.querySelector("video").currentTime > t,
          c.cut + 0.15,
        );
        await tap("#boardTab");
        await visible(".trace");
      }
      if (i === 1) {
        assert.match(await txt("#trendTitle"), /8 of 22 /);
        assert.match(await txt("#key"), /Your pick/);
      }
      if (i < 4) await tap("#next");
    }
    assert.equal(await txt("#points"), "8 / 10");
    assert.match(await txt("#detail"), /4 \/ 5 coverages/);
    await tap("#reset");
    await visible("#ink ellipse");
    assert.equal(await txt("#points"), "0 / 2");
    await p.emulateMedia({ reducedMotion: "reduce" });
    await select(clips[1]);
    await solve(clips[1]);
    assert(await el("#reset").isHidden());
    assert.equal(await txt("#points"), "2 / 2");
    await tap("#watch");
    await p.waitForFunction(() => !document.querySelector("video").paused);
    await tap("#next");
    await visible("#club");
    assert.equal(await el("#club option").count(), 33);
    assert.match(await txt("#poolSize"), /38,263/);
    await p.selectOption("#club", "DAL");
    await p.waitForFunction(() =>
      document.querySelector("#matchup").textContent.startsWith("DAL"),
    );
    for (const [i, k] of basic.entries()) {
      await el("#library button").nth(i).tap();
      assert.equal(await txt("#type"), names[k]);
      await tap("#practiceOne");
      await visible("#diagram svg");
      assert.match(await txt("#matchup"), /^DAL/);
      const answers = await el(".choice span").allInnerTexts();
      const hit = answers.findIndex((a) => a.startsWith(names[k]));
      assert(hit !== -1);
      await p.keyboard.press(String(hit + 1));
      await visible(".job");
      assert.match(await txt("#step"), /CORRECT/i);
      await p.waitForTimeout(375);
      await p.keyboard.press("1");
      await visible("#result");
      await fit();
    }
    await p.goto(base + "defense.html?play=2024_01_GB_PHI%3A2381");
    await visible("#diagram svg");
    assert.match(await txt("#matchup"), /GB defense vs PHI/i);
    await el(".choice").filter({ hasText: "Cover 1" }).tap();
    assert.match(await txt("#step"), /CORRECT/i);
    await p.route("**/clips/qb/gb.mp4", (r) => r.abort(), { times: 1 });
    await p.goto(base + "defense.html?clip=gb");
    await visible("#retry");
    assert.equal(await el(".choice:enabled").count(), 3);
    await tap("#retry");
    await visible("#ink ellipse");
    assert.match(await txt("#matchup"), /GB defense vs PHI/i);
    await p.route("**/coverage-index.json", (r) => r.abort(), { times: 1 });
    await tap("#practiceMode");
    await visible("#retry");
    await tap("#retry");
    await visible("#club");
    await tap("#filmMode");
    await visible("#ink ellipse");
    await p.goto(base + "defense.html?play=unknown");
    await visible("#warning");
    await visible("#diagram svg");
    await p.goto(base + "qb.html?clip=ari");
    await visible(".target:enabled");
    assert.match(await el("video").evaluate((v) => v.src), /^blob:/);
    await tap(".target");
    await visible("#result");
    assert.equal(await txt("#question"), "Romeo Doubs");
    assert.deepEqual(errors, []);
    console.log(
      "Five broadcasts, film controls, taps, keys, assignment scores, history, missed-play retry, team filters, six schemes, deep links and failure recovery passed.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
