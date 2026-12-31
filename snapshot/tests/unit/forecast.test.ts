import assert from "node:assert/strict";
import test from "node:test";
import { forecast, calendarText } from "../../src/domain/forecast";
import { changes, bounds } from "../../src/domain/civil";
test("union of both transition sets respects signs, duplicates and fractional offsets", () => {
  const us = { zone: "America/New_York" },
    uk = { zone: "Europe/London" },
    au = { zone: "Australia/Sydney" },
    fixed = { zone: "UTC", fixedOffset: 345 };
  assert.equal(forecast(us, uk, 2027)?.steps.length, 4);
  assert.equal(
    forecast(us, { zone: "America/Toronto" }, 2027)?.steps.length,
    0,
  );
  assert.equal(forecast(us, us, 2027)?.steps.length, 0);
  assert.equal(forecast(us, fixed, 2027)?.steps[0]?.to, 585);
  assert.equal(forecast(fixed, au, 2027)?.steps[0]?.to, 255);
  assert.equal(forecast(fixed, us, 2027)?.steps[0]?.to, -585);
  assert.equal(forecast(fixed, fixed, 2027)?.steps.length, 0);
  assert.equal(forecast(us, { zone: "Unknown" }, 2027), undefined);
  assert.equal(forecast(us, uk, 2010), undefined);
  const row = { zone: uk.zone, e: changes(uk, ...bounds(2027))[0]! },
    ics = calendarText([row, row], true, Date.UTC(2026, 1));
  assert.match(ics, /DTSTART:20270328T010000Z/);
  assert.equal(ics.match(/BEGIN:VEVENT/g)?.length, 1);
  for (const l of ics.split("\r\n")) assert.ok(Buffer.byteLength(l) <= 75);
});
