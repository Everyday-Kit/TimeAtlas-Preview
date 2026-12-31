import test from "node:test";
import assert from "node:assert/strict";
import { elapsedText, stepInstant } from "../../src/domain/elapsed";
test("relative slots and elapsed steps", () => {
  for (const [days, h, m, s] of [
    [0, 0, 5, "05分"],
    [0, 4, 3, "4时03分"],
    [0, 15, 3, "15时03分"],
    [1, 5, 6, "1天 5时06分"],
    [1, 15, 6, "1天15时06分"],
    [365, 5, 6, "1年 5时06分"],
    [365, 15, 6, "1年15时06分"],
    [368, 5, 6, "1年  3天 5时06分"],
    [464, 5, 6, "1年 99天 5时06分"],
    [465, 15, 6, "1年100天15时06分"],
  ] as const) {
    const n = days * 1440 + h * 60 + m;
    assert.equal(elapsedText(n, true), "+" + s);
    assert.equal(elapsedText(-n, true), "−" + s);
  }
  assert.equal(elapsedText(0, false), "00m");
  assert.equal(elapsedText(368 * 1440 + 306, false), "+1y   3d  5h 06m");
  for (const stamp of [
    "2026-12-30T23:43:22+08:00",
    "2026-12-31T23:43:22+05:45",
    "2026-03-08T01:30:00-05:00",
    "2026-11-01T01:30:00-04:00",
  ]) {
    const t = Date.parse(stamp);
    assert.equal(stepInstant(t, 120), t + 7200000);
    assert.equal(stepInstant(stepInstant(t, 120), -120), t);
  }
});
