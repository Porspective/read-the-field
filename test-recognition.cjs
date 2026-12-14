"use strict";
// Exercise real playback independently of test-unseen's fixed-rate tracking.
const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  path = require("node:path");
const expected = {
  gb: "A.J. Brown",
  nyj: "Runner Josh Allen",
  jax: "Dalton Kincaid",
  dal: "Dallas Goedert",
  cin: "DeVonta Smith",
  mia: "James Cook",
  la: "Khalil Shakir",
};
async function main() {
  if (!process.argv[2]) throw Error("Pass the broadcast fixture directory");
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 880 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(
      (process.env.BASE_URL || "http://127.0.0.1:8411/") + "duel.html",
    );
    await p.waitForSelector("#rush:enabled");
    await p.evaluate(() => {
      const vote = FilmIdentity.vote,
        read = ScoreReader.number;
      ScoreReader.number = async (c) => {
        window.attempts++;
        return read(c);
      };
      FilmIdentity.vote = (track, digits, t) => {
        const accepted = vote(track, digits, t);
        if (accepted) window.suggestions.push({ track: track.id, digits, t });
        return accepted;
      };
    });
    for (const k of process.argv.length > 3
      ? process.argv.slice(3)
      : Object.keys(expected)) {
      assert(expected[k], "Choose a labeled clip");
      await p.setInputFiles(
        "#local",
        path.resolve(process.argv[2], k + "1080.mp4"),
      );
      await p.waitForFunction(() =>
        document.querySelector("#scan").textContent.includes("Check the read"),
      );
      assert(await p.locator("#participants").isHidden());
      await p.evaluate(() => {
        window.suggestions = [];
        window.attempts = 0;
      });
      await p.click("#pass");
      await p.waitForSelector("#review");
      const names = await p.locator("#participants").innerText();
      assert(names.includes(expected[k]), names);
      console.log(
        k,
        names,
        await p.evaluate(() => ({
          attempts: window.attempts,
          suggestions: window.suggestions,
        })),
      );
    }
    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
