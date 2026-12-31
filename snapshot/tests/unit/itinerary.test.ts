import test from "node:test";
import assert from "node:assert/strict";
import { cities } from "../../src/data/cities";
import { fixed } from "../../src/data/zones";
import { initial, calculate, point } from "../../src/domain/duration";
import { parse, serialize, limit } from "../../src/domain/itinerary";
import { restore, saveDrafts } from "../../src/state/duration";
const clocks = new Map([...cities, ...fixed].map((c) => [c.id, c]));
test("v1 bilingual itinerary, fold, labels, manual edits and strict rejection", () => {
  for (const cn of [true, false])
    for (const ind of [true, false]) {
      const d = initial(
        clocks.get("new-york")!,
        Date.parse("2026-11-01T06:30Z"),
        ind,
      );
      const b = d.blocks[0]![1]!;
      b.plus = 1620;
      b.city = "fixed-utc-p345";
      b.kind = "custom";
      b.custom = '自定义 · "Flight"\n 🛬';
      b.name = "\\ · #1\n→";
      const text = serialize(d, clocks, cn);
      const result = parse(
        "\uFEFF" + text.replaceAll("\n", "\r\n") + "\r\n",
        clocks,
        !cn,
      );
      assert.equal(serialize(result.draft, clocks, cn), text);
      assert.equal(result.changed, false);
      const changed = parse(text.replace("01:30", "01:31"), clocks);
      assert.ok(changed.changed);
      assert.equal(calculate(changed.draft, clocks).summary!.sum, 1620);
      for (const bad of [
        text + "\nextra",
        text.replace("v1", "v2"),
        text.replace("UTC-05", "UTC+05"),
        text.replace("↓ +", "↓ -").replace(" +1", " -1"),
        text.replace("01-Nov", "31-Feb"),
        text.replace("America/New_York", "bad"),
        text.replace("\\n", "\\q"),
      ])
        assert.throws(() => parse(bad, clocks), /Line/);
    }
  assert.throws(() => parse("a".repeat(limit + 1), clocks));
});
test("both drafts survive storage and failed import", () => {
  const d = initial(clocks.get("guangzhou")!, Date.UTC(2027, 0, 2, 15, 30));
  const b = point(2, "doha", "");
  b.plus = 540;
  b.kind = "flight";
  const c = point(3, "doha", "");
  c.plus = 210;
  c.kind = "layover";
  const e = point(4, "london", "2027-01-03T11:30");
  e.kind = "flight";
  d.blocks[0]!.splice(1, 1, b, c, e);
  const text = serialize(d, clocks, false);
  assert.match(text, /Flight: 16h30m/);
  const edited = parse(
    text
      .replace("07:00", "08:00")
      .replace("7h30m", "8h30m")
      .replace("20h00m", "01m"),
    clocks,
  );
  assert.equal(edited.preview, text);
  let data = "";
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: () => data,
      setItem: (_: string, v: string) => (data = v),
    },
  });
  const drafts = [d, initial(clocks.get("london")!, Date.now(), true)];
  saveDrafts(1, drafts);
  assert.throws(() => parse(text.replace("11:30", "00:30"), clocks));
  assert.deepEqual(restore(clocks), { mode: 1, drafts });
  data = "{}";
  assert.equal(restore(clocks), undefined);
});
