import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { measure, at, cut, mirror, compare } from "./route-search.mjs";
const rows = JSON.parse(readFileSync(new URL("routes.json", import.meta.url)));
const line = (play, x = 1, speed = 1) => ({
  play,
  points: [
    [0, 0],
    [x * speed, 0],
    [x * 2 * speed, 0],
    [x * 3 * speed, 0],
  ],
});
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-6, [x, y]);
test("Arc length is invariant to sampling rate, while elapsed time measures speed differences", () => {
  const a = line(1),
    b = line(2, 1, 2);
  close(compare(a, [b], { span: 2 })[0].rms, 0);
  close(compare(a, [b], { mode: "time", span: 0.3 })[0].rms, Math.sqrt(14 / 3));
  assert.equal(compare(a, [b], { span: 3.1 }).length, 0);
  assert.equal(compare(b, [a], { span: 4 }).length, 0);
  const t = measure([
    [0, 0],
    [0, 0],
    [0, 2],
    [0, 2],
    [3, 2],
  ]);
  assert.deepEqual(at(t, 0), [0, 0]);
  assert.deepEqual(at(t, 2.5), [0.5, 2]);
  assert.deepEqual(cut(t, 1), [
    [0, 0],
    [0, 0],
    [0, 1],
  ]);
});
test("Mirror is optional, reflected coordinates remain aligned and input stays intact", () => {
  const x = line(1),
    y = line(2, -1);
  assert.ok(compare(x, [y], { span: 3 })[0].rms > 1);
  const [m] = compare(x, [y], { span: 3, reflect: true });
  assert.equal(m.mirrored, true);
  close(m.rms, 0);
  assert.deepEqual(mirror(m.track.points), y.points);
});
test("No later movement, name, or other route on the query play affects retrieval", () => {
  for (const mode of ["time", "shape"]) {
    const span = mode === "time" ? 0.2 : 2;
    const x = line(1),
      y = line(2),
      z = line(3, -1);
    const list = [x, line(1), y, line(2, -1), z];
    const result = () =>
      compare(x, list, { mode, span }).map((m) => [m.row.play, m.rms]);
    const before = result();
    assert.deepEqual(
      before.map((r) => r[0]),
      [2, 3],
    );
    x.points[3] = [100, 10];
    y.points[3] = [2, -50];
    y.name = "New name";
    assert.deepEqual(before, result());
  }
});
test("All 310 queries exclude their play and return at most one path per other play", () => {
  assert.equal(rows.length, 310);
  assert.equal(new Set(rows.map((x) => x.play)).size, 68);
  for (const [mode, span] of [
    ["time", 1.5],
    ["shape", 6],
  ]) {
    for (const q of rows) {
      const found = compare(q, rows, { mode, span });
      assert.equal(found.length, 67);
      assert.equal(new Set(found.map((x) => x.row.play)).size, 67);
      assert.ok(
        found.every(
          (m, i) =>
            Number.isFinite(m.rms) &&
            q.play !== m.row.play &&
            (!i || m.rms >= found[i - 1].rms),
        ),
      );
    }
  }
});
test("Opening example matches the hand-checked samples", () => {
  const q = rows.find((x) => x.play === 1993 && x.name === "Tyreek Hill");
  const [m, n] = compare(q, rows, { mode: "time", span: 1.5 });
  assert.equal(m.row.play, 4227);
  assert.equal(n.row.play, 4089);
  assert.equal(m.rms.toFixed(2), "0.25");
  assert.equal(n.rms.toFixed(2), "0.26");
  assert.equal(m.track.end, 3.7);
  assert.deepEqual(q.points[37], [-8.22, 24.06]);
  assert.deepEqual(m.row.points[37], [-4.15, 10.46]);
  assert.equal(Math.hypot(-8.22 + 4.15, 24.06 - 10.46).toFixed(1), "14.2");
});
