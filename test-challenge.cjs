const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  path = require("node:path");
(async () => {
  const b = await chromium.launch();
  try {
    const p = await b.newPage({
      hasTouch: true,
      permissions: ["clipboard-read", "clipboard-write"],
    });
    p.setDefaultTimeout(90000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    if (!process.argv[2])
      await p.route("**/*", (r) => {
        const u = new URL(r.request().url());
        return u.host === "localhost" && /^\/[a-z.0-9-]+$/.test(u.pathname)
          ? r.fulfill({ path: path.join(__dirname, u.pathname) })
          : r.abort();
      });
    const url = process.argv[2] || "https://localhost/call.html";
    const snap = async (name) => {
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      if (process.env.QA_DIR)
        await p.screenshot({
          path: path.join(process.env.QA_DIR, name + ".png"),
          fullPage: true,
        });
    };
    await p.goto(url, { waitUntil: "domcontentloaded" });
    await p.locator("#run").waitFor();
    for (const width of [1320, 760, 390, 320]) {
      await p.setViewportSize({ width, height: 844 });
      await snap("call" + width);
    }
    await p.setViewportSize({ width: 390, height: 844 });
    await p.waitForLoadState("load");
    const question = () => p.locator("#down").innerText();
    assert.equal(await question(), "4th & goal");
    for (const [i, pick] of ["run", "drop", "drop", "drop", "drop"].entries()) {
      console.log(await question());
      await p.tap("#" + pick);
      if (!i) {
        assert.equal(await p.locator("#full").innerText(), "Run 81%");
        await snap("answer");
      }
      await p.tap("#next");
    }
    assert.equal(await p.locator("#summary").innerText(), "You 5 · Model 3");
    await p.tap("#share");
    await snap("result");
    assert(
      (await p.evaluate(() => navigator.clipboard.readText())).includes("5/5"),
    );
    await p.tap("#again");
    assert(p.url().endsWith("set=2"));
    let offense = await p.locator("#attack").innerText();
    await p.reload({ waitUntil: "domcontentloaded" });
    await p.locator("#run").waitFor();
    assert.equal(await p.locator("#attack").innerText(), offense);
    for (let i = 0; i < 5; i++) {
      await p.tap("#drop");
      await p.tap("#next");
    }
    await p.tap("#share");
    assert(
      (await p.evaluate(() => navigator.clipboard.readText())).endsWith(
        "set=2",
      ),
    );
    if (!process.argv[2]) {
      await p.route("**/redzone.json", (r) => r.abort());
      await p.reload();
      await p.getByText("Try again").waitFor();
    }
    assert.deepEqual(errors, []);
    console.log("Touch, score, clipboard, new set, replay and layout passed");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
