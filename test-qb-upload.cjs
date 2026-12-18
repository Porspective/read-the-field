"use strict";
const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const base = process.argv[2] || "http://127.0.0.1:8411/";
const fixtures = process.argv.slice(3);
if (!fixtures.length)
  fixtures.push(
    "clips/qb/la.mp4",
    "clips/qb/ari.mp4",
    "clips/qb/gb.mp4",
    "clips/qb/sea.mp4",
    "clips/qb/mia.mp4",
  );
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({
      hasTouch: true,
      viewport: { width: 390, height: 900 },
    });
    const el = (s) => p.locator(s),
      errors = [],
      requests = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("request", (r) => {
      if (!["GET", "HEAD"].includes(r.method())) requests.push(r.url());
    });
    const upload = (file) =>
      p.setInputFiles("#local", {
        name: "unknown.mp4",
        mimeType: "video/mp4",
        buffer: fs.readFileSync(file),
      });
    const wait = async () => {
      await p.waitForFunction(
        () =>
          document.querySelector(".target:enabled") ||
          document.querySelector("#stamp").textContent === "Paused",
        null,
        { timeout: 65000 },
      );
      assert(
        (await el(".target:enabled").count()) >= 2,
        await el("#instruction").innerText(),
      );
    };
    const fit = async () =>
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        "horizontal overflow",
      );
    await p.goto(base + "qb.html");
    await el("#upload:enabled").waitFor();
    await p.setInputFiles("#local", {
      name: "broken.mp4",
      mimeType: "video/mp4",
      buffer: Buffer.from("invalid"),
    });
    await el("#resume:visible").waitFor();
    assert(await el("#tools").isHidden());
    await upload(fixtures[0]);
    await el("#tools:visible").waitFor();
    for (const [i, file] of fixtures.entries()) {
      await p.setViewportSize({
        width: [390, 320, 1280, 850, 900][i % 5],
        height: 900,
      });
      if (i) await p.emulateMedia({ reducedMotion: "reduce" });
      await upload(file);
      await wait();
      const n = await el(".target").count();
      assert(n <= 5);
      assert.equal(n, await el(".option").count());
      assert.equal(await el(".answer").count(), 0);
      assert(await el("#gameLog").isHidden());
      assert(await el("#coverageReport").isHidden());
      assert.equal(await el("#gameLog").textContent(), "");
      const expected = {
        "clips/qb/la.mp4": "Light offense →",
        "clips/qb/ari.mp4": "Dark offense →",
        "clips/qb/sea.mp4": "Light offense ←",
        "clips/qb/gb.mp4": "Light offense ←",
        "clips/qb/mia.mp4": "Light offense →",
      }[file];
      if (expected)
        assert((await el("#match").textContent()).startsWith(expected));
      assert.equal(await el(".option em").first().innerText(), "");
      const positions = await el(".target").evaluateAll((bs) =>
        bs.map((b) => b.getBoundingClientRect().toJSON()),
      );
      for (const [j, a] of positions.entries())
        for (const c of positions.slice(j + 1))
          assert(Math.hypot(a.x - c.x, a.y - c.y) >= a.width - 1);
      await fit();
      if (!i) {
        await el("#replay").tap();
        await wait();
        await el("#facing").selectOption("0");
        await wait();
      }
      await el(".target").first().tap();
      await el("#grade:visible").waitFor();
      if (!i) {
        await p.waitForFunction(() => !document.querySelector("video").paused);
        await el("#readAgain").tap();
      }
      await el(".target:disabled").first().waitFor();
      await fit();
      const probs = await el(".option em").allTextContents();
      assert(Math.abs(probs.reduce((v, t) => v + parseInt(t), 0) - 100) <= 3);
      await el("#gameLog")
        .waitFor({ timeout: 2800 })
        .catch(() => {});
      const chart = {
        "clips/qb/la.mp4": ["Cover 3", "2024_14_BUF_LA:2706"],
        "clips/qb/gb.mp4": ["Cover 1", "2024_01_GB_PHI:2381"],
        "clips/qb/mia.mp4": ["Cover 0", "2024_02_BUF_MIA:315"],
      }[file];
      if (chart && (await el("#gameLog").isVisible())) {
        await el("#coverageReport a").waitFor({ timeout: 8000 });
        assert((await el("#coverageReport").innerText()).includes(chart[0]));
        assert.equal(
          await el("#coverageReport a").getAttribute("href"),
          "defense.html?play=" + encodeURIComponent(chart[1]),
        );
      }
      console.log(
        file,
        await el("#match").innerText(),
        await el("#at").innerText(),
        probs.join("/"),
        await el("#gameLog").innerText(),
      );
      await el("#grade button")
        .nth(i ? n : 0)
        .tap();
      await el("#next:visible").waitFor();
      assert.equal(await el("#human").innerText(), "1");
      assert.equal(await el("#progressText").textContent(), "1 graded");
      if (!i) {
        await el(".target.answer").waitFor();
        await el("#frame").evaluate((s) => {
          s.value = Number(s.value) + 0.05;
          s.dispatchEvent(new Event("input"));
        });
        assert.equal(await el("#stamp").textContent(), "Preview");
        await el("#rescan").tap();
        await p.waitForFunction(
          () => document.querySelector("#stamp").textContent !== "Scanning",
          null,
          { timeout: 45000 },
        );
        assert(await el("#result").isHidden());
        assert(await el("#frame").isEnabled());
      }
    }
    assert.deepEqual(requests, []);
    assert.deepEqual(errors, []);
    console.log(
      "Upload, cancellation, local analysis, replay, scoring and rescan passed.",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
