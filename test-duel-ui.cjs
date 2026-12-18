"use strict";
const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  path = require("node:path");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({
        viewport: { width: 1280, height: 880 },
        hasTouch: true,
      }),
      errors = [];
    p.setDefaultTimeout(30000);
    p.on("pageerror", (e) => {
      console.error(e);
      errors.push(e.message);
    });
    const base = process.argv[2] || "http://127.0.0.1:8411/";
    const file = (f) => path.resolve(__dirname, f),
      v = (sel) => p.locator(sel).inputValue(),
      txt = (sel) => p.locator(sel).innerText();
    const wait = (sel) => p.waitForSelector(sel),
      tap = (sel) => p.tap(sel);
    const fast = () => p.locator("#tape").evaluate((t) => (t.playbackRate = 6));
    const scan = () =>
      p.waitForFunction(() =>
        document.querySelector("#scan").textContent.includes("Check the read"),
      );
    const shot = async (name) => {
      if (process.env.QA_DIR)
        await p.screenshot({
          path: path.join(process.env.QA_DIR, name + ".png"),
          fullPage: true,
        });
    };
    const layout = async (width, name) => {
      await p.setViewportSize({ width, height: 850 });
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        name,
      );
      await shot(name + width);
    };
    await p.goto(base + "call.html");
    await p.waitForURL("**/duel.html");
    await wait("#rush:enabled");
    for (const w of [1280, 881, 820, 390, 320]) await layout(w, "film");
    for (const [i, pick] of [
      "#rush",
      "#pass",
      "#pass",
      "#pass",
      "#rush",
      "#pass",
    ].entries()) {
      await wait("#rush:enabled");
      assert(await p.locator("#prediction").isHidden());
      await fast();
      await tap(pick);
      await wait("#graded");
      assert.equal(await txt("#mine"), String(i + 1));
      if (i === 3 || i === 5) {
        assert.match(await txt("#reason"), /through 2023/);
        assert.equal(
          await p.locator("#coverageReport a").getAttribute("href"),
          "defense.html?clip=" + (i === 3 ? "la" : "gb"),
        );
      } else assert(await p.locator("#coverageReport").isHidden());
      await shot("scored" + i);
      await tap("#next");
    }
    await wait("#rush:enabled");
    assert.equal(await txt("#mine"), "0");
    await p.setInputFiles("#local", {
      name: "invalid.mp4",
      mimeType: "video/mp4",
      buffer: Buffer.from("bad file"),
    });
    await wait("#fault");
    assert(await p.locator("#rush").isDisabled());
    await p.setInputFiles("#local", file("clips/series.webm"));
    await scan();
    assert(await p.locator("#rush").isDisabled());
    await p.fill("#offense", "Ardmore");
    await p.fill("#defense", "Ardmore");
    assert(await p.locator("#rush").isDisabled());
    await p.fill("#defense", "Marietta");
    await tap("#swap");
    assert.equal(await v("#offense"), "Marietta");
    await tap("#swap");
    await p.selectOption("#down", "1");
    await p.fill("#yards", "10");
    await tap("#extra summary");
    await p.fill("#goal", "5");
    assert(await p.locator("#rush").isDisabled());
    await p.fill("#goal", "40");
    await tap("#extra summary");
    await layout(390, "upload");
    await fast();
    await tap("#pass");
    await wait("#review");
    await tap("#actualRun");
    assert.equal(await txt("#mine"), "0");
    await tap("#correct");
    await tap("#actualPass");
    assert.equal(await txt("#mine"), "1");
    assert.equal(await p.locator("#rows tr").count(), 1);
    await tap("#next");
    await scan();
    let t = await p.locator("#tape").evaluate((t) => t.currentTime);
    console.log("Second setup", t);
    assert(t > 8 && t < 11.55);
    assert.equal(await v("#offense"), "Ardmore");
    await p.selectOption("#down", "1");
    await p.fill("#yards", "10");
    await tap("#showOnly");
    assert(await p.locator("#tape").evaluate((v) => v.paused));
    assert.match(await txt("#reason"), /1 earlier/);
    await tap("#watch");
    await wait("#review");
    await tap("#actualRun");
    assert.equal(await txt("#mine"), "1");
    assert.equal(await p.locator("#rows tr").count(), 2);
    const [chooser] = await Promise.all([
      p.waitForEvent("filechooser"),
      tap("#more"),
    ]);
    await chooser.setFiles(file("clips/wide.webm"));
    await scan();
    assert.equal(await v("#offense"), "Ardmore");
    assert.equal(await txt("#mine"), "1");
    await layout(900, "log");
    // Exercise a charted NFL broadcast through the upload path. Verify that
    // confirming a different outcome revokes the link to the defensive chart.
    await p.setInputFiles("#local", file("clips/qb/gb.mp4"));
    await scan();
    if (!(await p.locator("#goal").isVisible())) await tap("#extra summary");
    for (const [id, value] of Object.entries({
      offense: "PHI",
      defense: "GB",
      down: "2",
      yards: "7",
      goal: "67",
      quarter: "3",
      clock: "14:22",
      os: "17",
      ds: "19",
      year: "2024",
      gun: "1",
    })) {
      const selector = "#" + id;
      if (["quarter", "year", "down", "gun"].includes(id))
        await p.selectOption(selector, value);
      else await p.fill(selector, value);
    }
    await fast();
    await tap("#pass");
    await wait("#review");
    assert(await p.locator("#coverageReport").isHidden());
    await tap("#actualPass");
    await wait("#coverageReport a");
    assert.match(await txt("#coverageReport"), /GB · Cover 1 · 4 rushers/);
    assert.equal(
      await p.locator("#coverageReport a").getAttribute("href"),
      "defense.html?play=2024_01_GB_PHI%3A2381",
    );
    await tap("#correct");
    await tap("#actualRun");
    assert(await p.locator("#coverageReport").isHidden());
    if (process.argv[3]) {
      for (const [i, f] of process.argv.slice(3).entries()) {
        await p.setInputFiles("#local", path.resolve(f));
        await scan();
        console.log(await txt("#scan"), await txt("#basis"));
        assert.equal(await v("#offense"), "PHI");
        assert.equal(await v("#goal"), i ? "78" : "44");
        await fast();
        await tap("#pass");
        await wait("#review");
        assert.match(await txt("#reason"), /through 2023/);
        assert.match(
          await txt("#verify"),
          i ? /suggests Run/ : /suggests Dropback/,
        );
        console.log(
          await txt("#prediction"),
          await txt("#runPct"),
          await txt("#verify"),
        );
        await tap(i ? "#actualRun" : "#actualPass");
        await shot("broadcast" + i);
      }
    }
    await p.goto(base + "film.html?tracker=1");
    await p.waitForFunction(() => ready);
    await p.setInputFiles("#file", file("clips/wide.webm"));
    await p.waitForFunction(() => ready && !!challengeFile);
    await p.click("#openChallenge");
    const frame = p.frameLocator("#filmChallenge iframe");
    await frame.getByText("wide.webm", { exact: true }).waitFor();
    await frame.locator("#offense").waitFor();
    await p.click("#filmChallenge form button");
    assert(await p.locator("#filmChallenge").isHidden());
    assert.deepEqual(errors, []);
    console.log(
      "Guided game, invalid media, own film, grading, second snap, unscored read, carry-over and tracker passed",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
