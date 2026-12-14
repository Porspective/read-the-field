"use strict";
const assert = require("node:assert/strict");
const run = require("./audit-gap.cjs");
(async () => {
  for (const stride of [1, 3]) {
    const { rows, summary } = await run(stride);
    assert.equal(rows.length, 30);
    const checks = rows.flatMap((r) => r.checks);
    assert.equal(checks.length, 60);
    assert.equal(checks.filter((c) => c.hit).length, stride === 1 ? 58 : 57);
    assert.equal(summary.review.misses, 0);
    assert.equal(summary.review.hits, stride === 1 ? 4 : 5);
    const last = rows.find((r) => r.clip === "ucf" && r.frame === 150);
    assert.equal(Math.round(last.nearPair.marked), 172);
    if (stride === 1) {
      assert.equal(Math.round(last.nearPair.tracked), 112);
      assert.equal(Math.round(last.checks[3].error), 57);
      assert.equal(last.checks[3].drift, 2);
      assert.equal(last.checks[3].flag, "agree");
      assert.equal(summary.agree.misses, 2);
    } else {
      assert.equal(last.nearPair.tracked, null);
      assert.equal(last.checks[3].flag, "missing");
    }
    console.log(30 / stride, "fps audit passed", summary);
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
