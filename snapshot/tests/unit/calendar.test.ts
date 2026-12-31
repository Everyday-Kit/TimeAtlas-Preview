import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  countdown,
  resolveDay,
  validateCalendar,
  weekdays,
  emptyCalendar,
  type Dataset,
} from "../../src/domain/calendar";
import { defaultProfile, status } from "../../src/domain/planner";
import { parseInput } from "../../src/domain/engine";
import { timeline } from "../../src/domain/meeting";
import { holidayName, sourceName } from "../../src/ui/holiday-name";
const data = (area: string): Dataset =>
  JSON.parse(readFileSync("public/holidays/" + area + ".json", "utf8"));
const work = (area: string) => ({
  ...defaultProfile(),
  data: data(area),
  calendar: emptyCalendar(),
});
const key = "2027-01-01",
  p = parseInput(key + "T10:00")!;
test("New Year, observed dates and jurisdictions", () => {
  for (const [area, zone] of [
    ["CN", "Asia/Shanghai"],
    ["HK", "Asia/Hong_Kong"],
    ["JP", "Asia/Tokyo"],
    ["US-NY", "America/New_York"],
    ["GB-ENG", "Europe/London"],
  ]) {
    const pr = work(area!);
    assert.equal(status(p, pr), "off");
    const start = Date.parse(key + "T10:00Z");
    assert.equal(
      timeline({ start, end: start + 60000 }, { zone: zone! }, pr, true)
        .codes[0],
      3,
    );
  }
  assert.equal(resolveDay("2027-12-27", work("GB-ENG")).label?.[2], "observed");
  assert.equal(resolveDay("2027-01-04", work("GB-SCT")).working, false);
  assert.equal(resolveDay("2027-01-04", work("GB-WLS")).working, true);
  assert.equal(resolveDay("2027-02-12", work("HK")).working, true);
  assert.ok(!weekdays("riyadh").includes(5) && weekdays("riyadh").includes(0));
  assert.ok(
    !weekdays("dubai", 2021).includes(5) && weekdays("dubai", 2022).includes(5),
  );
});
test("Calendar days, overnight shifts, adjustments and missing data", () => {
  const pr = work("CN");
  assert.deepEqual(countdown("2026-12-31", pr), {
    days: 1,
    work: false,
    estimated: false,
  });
  assert.deepEqual(countdown("2027-02-05", pr), {
    days: 9,
    work: true,
    estimated: false,
  });
  assert.equal(status(parseInput("2027-02-14T10:00")!, pr), "work");
  assert.equal(status(parseInput("2027-02-14T23:00")!, pr), "rest");
  pr.calendar.adjustments = false;
  assert.equal(status(parseInput("2027-02-14T10:00")!, pr), "off");
  const night = { ...pr, start: 1320, end: 360 };
  assert.equal(status({ ...p, hour: 1 }, night), "off");
  night.calendar.holidays = false;
  assert.equal(status({ ...p, hour: 1 }, night), "work");
  assert.equal(countdown(key, defaultProfile()), undefined);
  assert.equal(countdown("2036-01-01", work("JP")), undefined);
  assert.deepEqual(countdown("2027-03-13", work("US-NY")), {
    days: 2,
    work: true,
    estimated: true,
  });
});
test("City overrides are inclusive, conflict checked and never change source data", () => {
  const pr = work("CN");
  const e = {
    id: "a",
    type: "work",
    start: "2026-12-31",
    end: key,
    name: "Shift",
  };
  pr.calendar = validateCalendar({
    ...pr.calendar,
    entries: [e, { ...e, id: "b" }],
  });
  assert.equal(status(p, pr), "work");
  assert.equal(status({ ...p, hour: 23 }, pr), "rest");
  assert.throws(
    () =>
      validateCalendar({
        ...pr.calendar,
        entries: [e, { ...e, id: "b", type: "off" }],
      }),
    /overlap/,
  );
  assert.throws(() =>
    validateCalendar({ ...pr.calendar, entries: [{ ...e, name: " " }] }),
  );
  assert.equal(status(p, work("CN")), "off");
});

import { recommend, scheduleRuns } from "../../src/domain/meeting";
test("recommendations reject days off, including meetings crossing local midnight", () => {
  const pr = work("CN"),
    city = { zone: "Asia/Shanghai" },
    target = Date.parse("2027-01-01T02:00Z");
  const b = { start: target - 6 * 3600000, end: target + 7 * 3600000 };
  const suggest = (allow: boolean) =>
    recommend(
      b,
      [timeline(b, city, pr, true, allow)],
      target,
      30,
      b.start - 3600000,
    );
  assert.equal(suggest(false).earlier.length + suggest(false).later.length, 0);
  assert.ok(suggest(true).later.length);
  pr.calendar.entries = [
    { id: "leave", name: "Leave", type: "off", start: key, end: "2027-01-04" },
  ];
  assert.equal(suggest(true).later.length, 0);
  assert.equal(status(parseInput("2027-01-04T12:00")!, pr), "off");
  const start = Date.parse("2026-12-31T15:30Z"),
    end = start + 3600000;
  const night = { ...pr, start: 1320, end: 300 };
  assert.deepEqual(
    scheduleRuns(start, end, city, night, true).map((r) => r.code),
    ["work", "off"],
  );
  assert.equal(timeline({ start, end }, city, night, true).excluded[60], 30);
});

test("Calendar presentation preserves source, local meaning and compact labels", () => {
  const label = (area: string, date: string) =>
    resolveDay(date, work(area)).label!;
  for (const area of ["HK", "US-NY"]) {
    const entry = label(area, key);
    assert.equal(holidayName(entry, true), "元旦");
    assert.equal(holidayName(entry, false), "New Year's Day");
  }
  assert.match(sourceName(label("HK", key)), /一月一日/);
  assert.equal(label("HK", "2027-12-27")[1], "圣诞节后首个非星期日");
  assert.equal(label("HK", "2027-02-09")[1], "春节（初四）（补假）");
  const sar = label("HK", "2029-07-02");
  assert.equal(holidayName(sar, true, true), "香港特区成立日（补假）");
  assert.equal(holidayName(sar, true), "香港特区成立纪念日（补假）");
  assert.equal(label("HK", "2033-10-01")[1], "重阳节 · 国庆节");
  assert.equal(label("CN", "2020-10-01")[1], "中秋节 · 国庆节");
  assert.equal(label("JP", "2026-09-22")[1], "国民假日");
  assert.deepEqual(label("JP", "2020-02-24").slice(1, 3), ["补假", "observed"]);
  assert.equal(label("KR", "2020-08-17")[2], "public");
  assert.equal(label("KR", "2025-05-06")[3]?.flags, "oo");
  assert.equal(label("ES-MD", "2020-11-02")[2], "observed");
  const estimated = resolveDay("2028-02-28", work("SG"));
  assert.equal(estimated.label?.[1], "开斋节（补假，推定）");
  assert.equal(estimated.quality, "rules");
  for (const area of ["UA", "LK"]) {
    assert.equal(countdown("2030-01-01", work(area)), undefined);
    assert.equal(resolveDay("2030-01-01", work(area)).quality, "unknown");
  }
});

test("Annual coverage is independent of date evidence and private choices", () => {
  const mh = work("IN-MH");
  const day = (s: string) => resolveDay(s, mh);
  assert.equal(day("2027-01-26").basis, "fixed");
  assert.equal(day("2027-01-26").estimated, false);
  assert.equal(day("2027-01-27").known, false);
  assert.equal(day("2027-01-27").working, true);
  assert.equal(day("2027-02-19").known, true);
  assert.equal(day("2027-02-19").estimated, true);
  assert.equal(countdown("2027-01-26", mh), undefined);
  const id = work("ID");
  assert.equal(resolveDay("2027-03-10", id).basis, "tentative");
  assert.equal(countdown("2027-03-09", id), undefined);
  id.calendar.holidays = false;
  assert.equal(resolveDay("2027-03-10", id).basis, "schedule");
  const mm = work("MM");
  assert.equal(resolveDay("2026-01-10", mm).estimated, false);
  assert.equal(resolveDay("2026-01-10", mm).basis, "adjustment");
  mm.calendar.adjustments = false;
  assert.equal(resolveDay("2026-01-10", mm).working, false);
  mm.calendar.adjustments = true;
  mm.calendar.entries.push({
    name: "personal day off",
    id: "off",
    start: "2026-01-10",
    end: "2026-01-10",
    type: "off",
  });
  assert.equal(resolveDay("2026-01-10", mm).working, false);
  assert.equal(resolveDay("2026-01-10", mm).basis, "manual");
  mm.calendar.entries.length = 0;
  mm.calendar.entries.push({
    name: "shift",
    id: "w",
    start: "2026-01-10",
    end: "2026-01-10",
    type: "work",
  });
  assert.equal(resolveDay("2026-01-10", mm).working, true);
  assert.equal(resolveDay("2026-01-10", mm).basis, "manual");
  assert.equal(resolveDay("2026-05-07", work("EG")).basis, "observed");
  assert.equal(resolveDay("2026-05-01", work("EG")).forced, undefined);
});

test("Regional and time-limited evidence stops at local boundaries", () => {
  const index = JSON.parse(readFileSync("public/holidays/index.json", "utf8"));
  for (const [city, area] of Object.entries({
    azores: "PT-20",
    lisbon: "PT",
    "new-delhi": "IN-DL",
    mumbai: "IN-MH",
    "kuala-lumpur": "MY-14",
  }))
    assert.equal(index[city], area);
  assert.equal(resolveDay("2026-05-25", work("PT")).working, true);
  assert.equal(
    resolveDay("2026-05-25", work("PT-20")).label?.[1],
    "亚速尔自治区日",
  );
  const ua = work("UA");
  assert.equal(resolveDay("2026-12-31", ua).quality, "verified");
  assert.equal(resolveDay("2027-01-01", ua).basis, "suspended");
  assert.equal(resolveDay("2027-01-28", ua).estimated, false);
  assert.equal(resolveDay("2027-01-29", ua).known, false);
  assert.equal(countdown("2027-01-28", ua), undefined);
  const end = Date.parse("2027-01-28T22:30Z");
  assert.equal(
    timeline({ start: end - 3600000, end }, { zone: "Europe/Kyiv" }, ua, true)
      .estimated,
    true,
  );
  ua.calendar.holidays = ua.calendar.adjustments = false;
  assert.equal(resolveDay("2027-01-29", ua).estimated, false);
});

test("Archive periods include intervening weekends without projecting future shifts", () => {
  const cn = work("CN");
  cn.days = [0, 1, 2, 3, 4, 5, 6];
  for (const key of ["2020-02-01", "2022-12-31", "2024-02-17", "2025-06-01"])
    assert.equal(resolveDay(key, cn).working, false);
  assert.equal(resolveDay("2024-02-09", cn).working, true);
  assert.equal(resolveDay("2025-02-08", cn).forced, "work");
  assert.equal(resolveDay("2028-01-01", cn).estimated, true);
  assert.equal(countdown("2028-01-01", cn), undefined);
  assert.equal(resolveDay("2022-03-23", work("UA")).known, false);
  assert.equal(resolveDay("2022-03-24", work("UA")).basis, "suspended");
  assert.equal(resolveDay("2030-06-10", work("PT-20")).label?.[3]?.flags, "pp");
});
