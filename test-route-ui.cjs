const assert = require("node:assert/strict"),
  { chromium } = require("playwright");
const path = require("node:path");
(async () => {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const p = await browser.newPage({
      hasTouch: true,
      viewport: { width: 1260, height: 950 },
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const local = !process.argv[2];
    const src = process.argv[2] || "https://localhost/routes.html";
    if (local)
      await p.route("https://localhost/**", (r) => {
        const file = r.request().url().split("/").pop();
        if (
          ![
            "routes.html",
            "routes.css",
            "routes.json",
            "route-search.mjs",
            "routes.mjs",
          ].includes(file)
        )
          return r.abort();
        return r.fulfill({ path: path.resolve(file) });
      });
    p.setDefaultTimeout(12500);
    const el = (id) => p.locator("#" + id);
    const shot = async (name) => {
      if (process.env.QA_DIR)
        await p.screenshot({
          path: path.join(process.env.QA_DIR, name + ".jpg"),
          quality: 92,
        });
    };
    await p.goto(src);
    await el("desk").waitFor();
    assert.equal(await p.locator("#choice option").count(), 310);
    assert.match(await el("story").innerText(), /14.2 yd apart/);
    assert.match(await el("results").innerText(), /Robinson/);
    await shot("main");
    await el("go").click();
    await p.waitForTimeout(375);
    assert.equal(await el("go").innerText(), "Pause");
    await el("go").click();
    assert.equal(await el("go").innerText(), "Resume");
    await el("seek").focus();
    await p.keyboard.press("End");
    assert.equal(await el("now").innerText(), "6.6 s");
    await el("shape").click();
    await el("flip").check();
    await el("another").click();
    assert.match(await el("base").innerText(), /Gronkowski/);
    const rank = await p.locator("#results b").first().innerText();
    await p.locator("#results button").first().click();
    assert.ok((await el("base").innerText()).includes(rank));
    for (const width of [851, 780, 390, 320]) {
      await p.setViewportSize({ width, height: 844 });
      await p.evaluate(() => scrollTo(0, 0));
      await p.waitForTimeout(120);
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await shot("check" + width);
    }
    await p.setViewportSize({ width: 390, height: 844 });
    await el("draw").tap();
    await el("field").tap();
    assert.match(await el("prompt").innerText(), /Too short/i);
    const box = await el("field").boundingBox();
    const cdp = await p.context().newCDPSession(p);
    const touch = (type, x, y) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints:
          x === undefined
            ? []
            : [{ x: box.x + box.width * x, y: box.y + box.height * y }],
      });
    await touch("touchStart", 0.48, 0.85);
    for (let i = 1; i <= 18; i++)
      await touch(
        "touchMove",
        0.48 + Math.max(0, i - 11) * 0.023,
        0.85 - i * 0.023,
      );
    await touch("touchEnd");
    assert.match(await el("base").innerText(), /Your sketch/);
    assert.equal(await p.locator("#results button").count(), 2);
    assert.ok(await el("time").isDisabled());
    await shot("drawn");
    await el("draw").tap();
    await el("draw").tap();
    await el("another").tap();
    await el("time").tap();
    await el("flip").uncheck();
    assert.equal(await el("time").getAttribute("aria-pressed"), "true");
    await p.reload();
    await el("desk").waitFor();
    await shot("phone");
    if (local) {
      await p.route("**/routes.json", (r) => r.abort(), { times: 1 });
      await p.reload();
      await p.getByText("Try again").click();
      await el("desk").waitFor();
    }
    assert.deepEqual(errors, []);
    console.log(
      "Passed on",
      src,
      "including animation, comparisons, drawing and navigation.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
