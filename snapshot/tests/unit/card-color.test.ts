import test from "node:test";
import assert from "node:assert/strict";
import { anchors, sample, cardColor, cardInk } from "../../src/domain/card-color";
import { contrast } from "../../src/domain/sky";
test("short day, nautical fallback, original palettes and readable continuous colors", () => {
  const H = 3600000;
  const stops = anchors([
    { rise: 6 * H, set: 7 * H, dawn: 5 * H, dusk: null },
    { rise: 9 * H, set: 22 * H, dawn: null, dusk: 23 * H },
  ]);
  for (const [h, light, dark] of [
    [5, "163c60", "17233f"],
    [6, "f7e9c9", "4d402b"],
    [6.5, "e4f0ff", "253b50"],
    [7, "f3e4d8", "503b36"],
    [8, "163c60", "17233f"],
  ] as const) {
    assert.equal(Buffer.from(sample(stops, h * H)).toString("hex"), light);
    assert.equal(Buffer.from(sample(stops, h * H, true)).toString("hex"), dark);
  }
  for (const dark of [false, true])
    for (let m = 0; m < 1440; m++) {
      const bg = sample(stops, m * 60000, dark);
      assert.ok(contrast(bg, cardInk(bg)) >= 4.5);
    }
  const ms = Date.UTC(2027, 0, 1, 0, 15);
  const site = { zone: "UTC", fixedOffset: 345 };
  assert.deepEqual(cardColor(ms, site), [247, 233, 201]);
  assert.deepEqual(cardColor(ms, site, true), [77, 64, 43]);
});
