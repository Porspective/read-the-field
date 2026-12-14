"use strict";
const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({
      viewport: { width: 1280, height: 920 },
      hasTouch: true,
    });
    const base = process.argv[2] || "http://127.0.0.1:8411/";
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const el = (s) => p.locator(s);
    await p.goto(base + "qb-routes.html");
    await el(".option").first().waitFor();
    const fit = async () =>
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    await p.waitForFunction(
      () => document.querySelector("#stamp").textContent === "−0.2 s",
    );
    await el("#replay").tap();
    await p.waitForFunction(
      () => document.querySelector("#stamp").textContent !== "−0.2 s",
    );
    await p.emulateMedia({ reducedMotion: "reduce" });
    let you = 0,
      cpu = 0;
    for (const [i, width] of [1280, 850, 390, 320, 990].entries()) {
      await p.setViewportSize({ width, height: 844 });
      await fit();
      assert.equal(await el(".target").count(), 5);
      assert.equal(await el(".answer").count(), 0);
      assert.equal(
        await el("#progressText").textContent(),
        "Pass " + (i + 1) + " / 5",
      );
      if (!i) await p.keyboard.press("a");
      else if (i === 2) await el(".target").nth(i).tap();
      else await el(".option").nth(i).tap();
      await el("#result").waitFor();
      const answer = await el(".target.answer").textContent();
      const prompt = await el("#instruction").textContent();
      assert(prompt.includes("Target was " + answer));
      assert(prompt.includes("You chose " + "ABCDE"[i]));
      you += +(answer === "ABCDE"[i]);
      cpu += +prompt.includes("Model chose " + answer);
      for (const id of ["human", "cpu"])
        assert.equal(
          +(await el("#" + id).innerText()),
          id === "human" ? you : cpu,
        );
      await fit();
      await p.keyboard.press("a");
      assert.equal(await el(".option:disabled").count(), 5);
      await el("#next").tap();
    }
    assert.equal(await el("#human").innerText(), "0");
    assert.equal(await el("#cpu").innerText(), "0");
    await p.route("**/qb-plays.json", (r) => r.abort());
    await p.reload();
    await el("#load")
      .getByText(/Couldn’t/)
      .or(p.getByText(/Couldn’t load the game/))
      .first()
      .waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "QB controls, replay, scoring, restart, mobile and error state passed",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
