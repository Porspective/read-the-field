"use strict";
const assert = require("node:assert/strict"),
  { chromium } = require("playwright"),
  fs = require("node:fs");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({
      viewport: { width: 1360, height: 900 },
      hasTouch: true,
    });
    const base = process.argv[2] || "http://127.0.0.1:8411/";
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const el = (id) => p.locator("#" + id);
    const fits = async () =>
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        p.url(),
      );
    await p.goto(base + "lab.html");
    await el("accuracy").waitFor();
    assert.equal(await el("accuracy").innerText(), "74.4%");
    assert.match(await el("delta").innerText(), /129 more/);
    const first = await el("reference").innerText();
    await el("nextMiss").tap();
    assert.notEqual(await el("reference").innerText(), first);
    await el("minimum").fill("80");
    assert.equal(await el("accuracy").innerText(), "90.5%");
    assert.match(await el("coverage").innerText(), /36.8%/);
    const wait = p.waitForEvent("download");
    await el("csv").click();
    const csv = fs
      .readFileSync(await (await wait).path(), "utf8")
      .trim()
      .split("\n");
    assert.equal(csv.length, 12627);
    assert(csv.every((row) => row.split(",").length === 16));
    await el("minimum").fill("50");
    await el("season").selectOption("2024");
    await p.waitForFunction(() =>
      document.getElementById("delta").innerText.includes("114 more"),
    );
    await el("down").selectOption("3");
    await el("rerun").click();
    await el("accuracy").waitFor();
    await p.setViewportSize({ width: 320, height: 680 });
    await fits();
    await el("trackLink").tap();
    const trial = async () => {
      await p.waitForSelector("#retry:enabled");
      await el("clean").waitFor();
      const counts = await Promise.all(
        ["clean", "broken"].map(async (id) =>
          (await el(id).locator("b").innerText()).split(" / ").map(Number),
        ),
      );
      console.log(counts);
      await fits();
      return counts;
    };
    const [full, gap] = await trial();
    assert(full[0] > 120 && gap[0] < full[0] && gap[0] > 0 && gap[1] === 144);
    await el("clean").tap();
    await p.locator("#frames button").last().tap();
    assert.match(await el("frameLabel").innerText(), /Continuous · 6.0/);
    await el("gap").selectOption("8");
    assert.equal((await trial())[1][0], 0);
    await el("sample").selectOption("aerial");
    assert.equal((await trial())[0][1], 63);
    await el("gap").selectOption("5");
    assert((await trial())[1][0] > 0);
    for (const name of ["call", "duel", "film"]) {
      await p.goto(base + name + ".html", { waitUntil: "domcontentloaded" });
      await p.locator('header a[href="lab.html"]').waitFor();
      assert(
        await p
          .locator("header")
          .evaluate((e) => e.scrollWidth <= e.clientWidth),
        name,
      );
    }
    assert.deepEqual(errors, []);
    console.log("Lab UI checks passed");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
