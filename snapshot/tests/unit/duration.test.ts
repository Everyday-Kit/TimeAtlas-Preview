import test from "node:test";
import assert from "node:assert/strict";
import { cities } from "../../src/data/cities";
import {
  point,
  calculate,
  absolute,
  choices,
  timeAt,
  rearrange,
} from "../../src/domain/duration";
const catalog = new Map(cities.map((c) => [c.id, c]));
test("Guangzhou, Doha, London and relative anchors", () => {
  const a = point(0, "guangzhou", "2027-01-02T23:30"),
    b = point(1, "doha", ""),
    c = point(2, "doha", ""),
    e = point(3, "london", "2027-01-03T11:30");
  b.plus = 540;
  c.plus = 210;
  b.kind = e.kind = "flight";
  c.kind = "layover";
  const d = { independent: false, blocks: [[a, b, c, e]] },
    calc = () => calculate(d, catalog);
  assert.equal(calc().summary!.sum, 1200);
  assert.equal(calc().summary!.totals[0]!.minutes, 990);
  const at = calc().rows[0]![1]!.at!;
  b.city = "london";
  assert.equal(calc().rows[0]![1]!.at, at);
  a.time = "2027-01-02T23:31";
  assert.equal(calc().rows[0]![2]!.at, at + 211 * 60000);
  rearrange(d, [b, c, e], catalog);
  assert.equal(b.plus, undefined);
  assert.equal(c.kind, "layover");
});
test("union, idle, zero, negatives, DST and date line", () => {
  const p = (h: string) => point(0, "london", "2027-01-01T" + h);
  const calc = (a: string, b: string, c: string) =>
    calculate(
      {
        independent: true,
        blocks: [
          [p("09:00"), p(a)],
          [p(b), p(c)],
        ],
      },
      catalog,
    ).summary;
  let s = calc("12:30", "14:00", "19:00")!;
  assert.deepEqual([s.sum, s.span, s.idle], [510, 600, 90]);
  s = calc("12:00", "11:00", "13:00")!;
  assert.deepEqual([s.sum, s.span, s.idle], [300, 240, 0]);
  assert.equal(calc("08:00", "09:00", "09:00"), null);
  assert.equal(calc("09:00", "09:00", "09:00")!.sum, 0);
  const ny = catalog.get("new-york")!,
    fold = choices(ny, "2026-11-01T01:30");
  assert.equal(choices(ny, "2026-03-08T02:30").length, 0);
  const a = p("");
  absolute(a, ny, fold[1]!);
  assert.equal(a.fold, -300);
  const at = Date.UTC(2027, 0, 1, 8);
  assert.ok(
    timeAt(catalog.get("honolulu")!, at) < timeAt(catalog.get("tokyo")!, at),
  );
});
