"use strict";
const assert = require("node:assert/strict"),
  { chromium } = require("playwright"),
  path = require("node:path");
const reels = require("./duel-tracks.json");
for (const [name, reel] of Object.entries(reels)) {
  assert.equal(reel.frames.length, { buffalo: 303, smu: 135, ucf: 255 }[name]);
  assert(reel.frames[0].slice(3).filter(Boolean).length > 4);
  for (const frame of reel.frames) {
    assert.equal(frame.length, 3 + reel.targets.length);
    for (const p of frame.slice(3))
      if (p) assert(p[0] >= 0 && p[0] < reel.w && p[1] >= 0 && p[1] < reel.h);
  }
}
// Spot checks on unseeded frames, for regression only.
for (const [i, x, y] of [
  [120, 845, 215],
  [150, 773, 173],
  [180, 686, 205],
  [210, 689, 177],
  [240, 661, 223],
  [255, 660, 227],
]) {
  const p = reels.buffalo.frames[i][4];
  assert(Math.hypot(p[0] - x, p[1] - y) < 22);
}
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const page = await b.newPage({
      viewport: { width: 1320, height: 920 },
      hasTouch: true,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(20000);
    const el = (id) => page.locator("#" + id),
      mode = (id) => page.locator('[data-mode="' + id + '"]');
    const snap = async (n) => {
      if (process.env.QA_DIR)
        await page.locator(".left").screenshot({
          path: path.join(process.env.QA_DIR, "marked-" + n + ".png"),
        });
    };
    const count = () => el("trackingCount").innerText();
    const pixels = () =>
      el("overlay").evaluate((c) => {
        const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
        let lime = 0,
          ice = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (!d[i + 3]) continue;
          if (d[i] > 185 && d[i + 1] > 228 && d[i + 2] < 150) lime++;
          if (d[i] < 150 && d[i + 1] > 213 && d[i + 2] > 215) ice++;
        }
        return [lime, ice];
      });
    const tick = async (t) =>
      page.waitForFunction(
        (t) => document.querySelector("video").currentTime > t,
        t,
      );
    await page.goto(process.argv[2] || "http://127.0.0.1:8411/duel.html");
    await el("trackingCount").waitFor();
    await page.waitForSelector("#rush:enabled");
    console.log("Opening", await count());
    await snap("open");
    const [lime, ice] = await pixels();
    assert(lime > 80 && ice > 15);
    await mode("solo").tap();
    assert.equal(await count(), "SOLO");
    assert(
      (await pixels())[1] > 0,
      "Sideline stays on when isolating a player",
    );
    await el("duelEdges").tap();
    assert.equal((await pixels())[1], 0);
    await el("duelEdges").tap();
    await mode("off").tap();
    assert.deepEqual(await pixels(), [0, 0]);
    await mode("all").tap();
    await el("paths").tap();
    assert.equal(await el("paths").getAttribute("aria-pressed"), "false");
    await el("paths").tap();
    await el("slow").tap();
    assert.equal(await el("tape").evaluate((v) => v.playbackRate), 0.5);
    await el("slow").tap();
    await el("rush").tap();
    await tick(4.12);
    await el("play").tap();
    await snap("run");
    await el("play").tap();
    await el("graded").waitFor();
    assert.equal(await el("mine").innerText(), "1");
    await page.setViewportSize({ width: 390, height: 844 });
    await el("next").tap();
    await page.waitForSelector("#rush:enabled");
    await snap("smu");
    assert((await pixels())[0] > 40);
    await el("pass").tap();
    await el("graded").waitFor();
    await el("next").tap();
    await page.waitForSelector("#rush:enabled");
    await snap("ucf");
    assert((await pixels())[0] > 40);
    await el("local").setInputFiles(path.join(__dirname, "clips/wide.webm"));
    await page.waitForFunction(() =>
      document.querySelector("#scan").textContent.includes("Check the read"),
    );
    console.log("Overhead", await count());
    assert.equal(await count(), "22 TRACKED");
    await snap("drone");
    await el("offense").fill("Owls");
    await el("defense").fill("Lions");
    await el("cyclePlayer").tap();
    await mode("solo").tap();
    assert.equal(await count(), "SOLO");
    await mode("all").tap();
    const rect = await el("overlay").boundingBox();
    await page.touchscreen.tap(
      rect.x + rect.width * 0.27,
      rect.y + rect.height * 0.5,
    );
    const selected = await el("overlay").getAttribute("aria-label");
    assert.match(selected, /Following TRACK /);
    assert(!selected.includes("TRACK 01"));
    await el("rush").tap();
    await tick(3.5);
    await el("play").tap();
    await snap("drone-live");
    assert((await pixels())[1] > 20);
    await el("play").tap();
    await el("review").waitFor();
    await el("actualRun").tap();
    await el("replay").tap();
    await tick(0.45);
    await el("play").tap();
    assert((await pixels())[0] > 40);
    assert.equal(await el("overlay").getAttribute("aria-label"), selected);
    assert.equal(await el("mine").innerText(), "1");
    console.log(
      "Selection, overlays, upload movement, grading, replay and half speed passed.",
    );
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
