import test from "node:test";
import assert from "node:assert/strict";
import * as E from "../../src/domain/engine";
import * as G from "../../src/domain/planner";
import * as Q from "../../src/domain/meeting";
import { cities } from "../../src/data/cities";
import { fixed, regional, matches } from "../../src/data/zones";
const ny = cities.find((c) => c.id === "new-york")!;
test("catalog, aliases, quarter hours and historical offsets", () => {
  assert.deepEqual(
    [
      cities.length,
      regional.length,
      fixed.length,
      new Set(cities.map((c) => c.bundle)).size,
    ],
    [112, 25, 105, 6],
  );
  assert.ok(regional.some((c) => matches(c, "PDT")));
  assert.equal(E.offset(Date.UTC(1980, 0, 1), "Asia/Kathmandu"), 330);
  assert.equal(E.offset(Date.UTC(2026, 0, 1), "Asia/Kathmandu"), 345);
  assert.equal(E.effective(Date.UTC(2026, 6, 1), ny, false), -300);
});
test("civil-time boundaries, leap years, gaps, folds, skipped date", () => {
  assert.ok(E.parseInput("2000-02-29T00:00"));
  for (const s of ["1900-02-29T00:00", "2101-01-01T00:00", "2026-01-01T24:00"])
    assert.equal(E.parseInput(s), null);
  assert.equal(
    E.fromWall(E.parseInput("2026-03-08T02:30")!, ny, true).length,
    0,
  );
  assert.equal(
    E.fromWall(E.parseInput("2026-11-01T01:30")!, ny, true).length,
    2,
  );
  assert.equal(Q.dayBounds("2011-12-30", { zone: "Pacific/Apia" }, true), null);
  assert.equal(
    E.inputValue(E.local(Date.UTC(2025, 11, 31, 10), fixed.at(-1)!, true)),
    "2026-01-01T00:00",
  );
});
test("overnight work belongs to starting day and observes custom days off", () => {
  const p = { ...G.defaultProfile(), start: 1320, end: 120, days: [5] };
  const t = E.parseInput("2026-01-03T01:00")!;
  assert.equal(G.status(t, p), "work");
  assert.equal(G.status(t, {
    ...p,
    calendar: { holidays: true, adjustments: true, entries: [
      { id: "off", name: "Day Off", start: "2026-01-02", end: "2026-01-02", type: "off" },
    ] },
  }), "off");
});
test("alignment, minimum lead, timeline and alternative costs", () => {
  const now = Date.UTC(2026, 2, 9, 12, 1),
    target = Q.alignStart(now, ny, true, 15, now)!;
  assert.equal(target, Date.UTC(2026, 2, 9, 12, 45));
  const bounds = Q.nearbyBounds(target, 30, now)!;
  const rec = Q.recommend(
    bounds,
    [Q.timeline(bounds, ny, G.defaultProfile(), true)],
    target,
    30,
    now,
  );
  assert.equal(rec.preferred?.total, 15);
  assert.equal(rec.later[0].total, 0);
  assert.equal(rec.earlier.length, 0);
});
test("45- and 90-minute meetings support alignment and exact quick adjustment", () => {
  assert.deepEqual(Q.MEETING_DURATIONS, [15, 30, 45, 60, 90, 120]);
  const now = Date.UTC(2026, 2, 9, 12), start = Date.UTC(2026, 2, 9, 13);
  for (const duration of [45, 90]) {
    assert.equal(Q.alignStart(start, ny, true, duration, now), start);
    assert.equal(Q.quickStart(start, duration, ny, true, duration, true, now), start + duration * E.MIN);
    assert.equal(Q.quickStart(start, 15, ny, true, duration, true, now), null);
    assert.equal(Q.shareOptions("time", duration, true).duration, duration);
  }
});
test("public allowlist and UTF-8 calendar folding", () => {
  const state = {
    home: "a",
    others: ["b"],
    dst: true,
    format: 24,
    profiles: { a: { note: "private" } },
    lat: 1,
  };
  const x = Q.sharePayload(state, 0, ny, "time", undefined, 30, {
    title: "同步",
  });
  assert.deepEqual(Object.keys(x), [
    "home",
    "others",
    "dst",
    "format",
    "instant",
    "duration",
    "title",
  ]);
  assert.equal(Q.validateShare(x, () => true).title, "同步");
  for (const bad of [
    { others: ["a"] },
    { duration: 0 },
    { instant: Infinity },
    { title: "\r\n" },
  ])
    assert.throws(() => Q.validateShare({ ...x, ...bad }, () => true));
  const cal = Q.calendar({
    start: 0,
    end: 60000,
    title: "中文".repeat(30),
    description: "a,b;c\nd",
    uid: "x",
    now: 0,
  });
  assert.match(cal, /DTSTART:19700101T000000Z/);
  assert.ok(cal.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));
});

test("PNG uses fixed-time duration rules without a new link protocol", () => {
  assert.deepEqual(Q.shareOptions("image", 30, false), Q.shareOptions("time", 30, false));
  assert.deepEqual(Q.shareOptions("image", 75, true), Q.shareOptions("time", 75, true));
  assert.equal(Q.shareOptions("image", null, false).duration, null);
});

test("QR code encodes a fixed-time share locally", async () => {
  const { qrcodegen } = await import("../../src/vendor/qrcodegen");
  const qr = qrcodegen.QrCode.encodeText("https://everyday-kit.github.io/TimeAtlas/?atlas=%7B%7D", qrcodegen.QrCode.Ecc.LOW);
  assert.ok(qr.size >= 21 && qr.size <= 177);
  assert.equal(qr.getModule(0, 0), true);
  assert.equal(qr.getModule(1, 1), false);
});

import { encodeShare, decodeShare } from "../../src/domain/share-codec";
import { shareCode, clockId } from "../../src/data/share-codes";
test("v1 text shares use stable unique codes for every catalog clock", () => {
  const ids = [...cities, ...regional, ...fixed].map(c => c.id).concat("browser-local");
  const codes = ids.map(shareCode);
  assert.equal(new Set(codes).size, ids.length);
  assert.deepEqual(codes.map(clockId), ids);
  const has = (id: string) => ids.includes(id);
  const base = {home:"guangzhou", others:["new-york","london","sydney","tokyo","hong-kong"], dst:true, format:24 as const};
  assert.equal(encodeShare(base), "1.CAN-NYC-LON-SYD-TYO-HKG");
  const time = {...base, instant:Date.UTC(2026,11,30,8), duration:30};
  assert.equal(encodeShare(time), "1.CAN-NYC-LON-SYD-TYO-HKG.huidc.u");
  assert.deepEqual(decodeShare(encodeShare(time), has), Q.validateShare(time, has));
  for (const format of [12,24] as const) for (const dst of [true,false]) {
    for (const instant of [undefined, Date.UTC(1900,0,1), Date.UTC(2100,11,31)]) {
      const value = {...base, home:"browser-local", others:["zone-et","fixed-utc-m330","fixed-utc-p840"], localZone:"Asia/Shanghai", format, dst, instant, ...(instant===undefined?{}:{duration:720,title:"同步会议 🚀",description:"A.B / 中文 & ?#"})};
      assert.deepEqual(decodeShare(encodeShare(value), has), Q.validateShare(value, has));
    }
  }
  for (const invalid of ["2.CAN", "1.CAN-CAN", "1.BADCODE", "1.CAN.1z!", "1.CAN..u", "1.CAN...4", "1.LOC", "1.UM0000", "1.UP0860", "1.CAN.1.0", "1.CAN.1.u..YQ", "1.CAN.1.u...!"])
    assert.throws(() => decodeShare(invalid, has), invalid);
});
