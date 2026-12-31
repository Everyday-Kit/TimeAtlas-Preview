const test = require("node:test"),
  assert = require("node:assert/strict");
const vm = require("node:vm"),
  fs = require("node:fs");
const box = { Date };
vm.runInNewContext(
  fs.readFileSync(
    require.resolve("../../public/vendor/astronomy.browser.min.js"),
    "utf8",
  ),
  box,
);
globalThis.Astronomy = box.Astronomy;
const { cities: TimeAtlasCities } = require("../../src/data/cities.ts");
const TimeAtlasZones = require("../../src/data/zones.ts");
const AtlasAstro = require("../../src/domain/astronomy.ts");
const A = AtlasAstro,
  refs = require("../fixtures/reference.json");
const delta = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
test("geographic catalog and unsupported dates", () => {
  const ids = require("../fixtures/geonames.json");
  for (const c of TimeAtlasCities) assert.ok(ids[c.id] && A.hasPoint(c));
  assert.equal(
    new Set(TimeAtlasCities.map((c) => c.lat + "," + c.lon)).size,
    112,
  );
  assert.equal(new Set(Object.values(ids)).size, 112);
  for (const c of [...TimeAtlasZones.regional, ...TimeAtlasZones.fixed])
    assert.ok(!A.hasPoint(c));
  for (const d of ["2101-01-01", "1899-12-31", "2011-12-30", "2023-02-29"])
    assert.throws(() => A.bounds(d, "Pacific/Apia"));
  assert.throws(() => A.phase(Date.UTC(1800, 0, 1)));
});
test("Skyfield / JPL DE421 reference events, phase and topocentric positions", () => {
  const errors = { normal: 0, high: 0, phase: 0, light: 0, position: 0 };
  for (const r of refs) {
    const e = A.solar(r.date, r),
      p = A.phase(r.at),
      h = A.position(r.at, r);
    assert.ok(
      e.duration >= 0 &&
        e.duration <= e.end - e.start &&
        Number.isFinite(h.limb),
    );
    for (const k of ["rise", "set"]) {
      if (r[k] === null) {
        assert.equal(e[k], null);
        continue;
      }
      const group = Math.abs(r.lat) > 60 ? "high" : "normal";
      errors[group] = Math.max(errors[group], Math.abs(e[k] - r[k]) / 1000);
      assert.equal(A.dateKey(e[k], r.zone), r.date);
    }
    for (const k of ["sun", "moon"])
      errors.position = Math.max(
        errors.position,
        Math.abs(r[k][0] - h[k].alt),
        delta(r[k][1], h[k].az),
      );
    errors.phase = Math.max(errors.phase, delta(r.phase, p.angle));
    errors.light = Math.max(errors.light, 100 * Math.abs(r.light - p.light));
  }
  console.log("maximum seconds, degrees and percentage points", errors);
  assert.ok(
    errors.normal <= 120 &&
      errors.high <= 120 &&
      errors.phase <= 1 &&
      errors.light <= 1 &&
      errors.position < 0.1,
  );
});
test("DST and polar intervals", () => {
  for (const [id, date, hours] of [
    ["new-york", "2024-03-10", 23],
    ["new-york", "2024-11-03", 25],
    ["lord-howe", "2026-10-04", 23.5],
    ["lord-howe", "2026-04-05", 24.5],
  ]) {
    const e = A.solar(
      date,
      TimeAtlasCities.find((c) => c.id === id),
    );
    assert.equal((e.end - e.start) / 3600000, hours);
    assert.ok(
      e.dawn < e.rise && e.rise < e.noon && e.noon < e.set && e.set < e.dusk,
    );
  }
  const c = refs.find((x) => x.name === "tromso");
  assert.equal(A.solar("2026-06-21", c).state, "always-above");
  assert.equal(A.solar("2026-12-21", c).state, "always-below");
});

test("daily altitude samples cover ordinary, DST and fractional DST civil days", () => {
  for (const [id, date, hours] of [
    ["new-york", "2024-03-09", 24],
    ["new-york", "2024-03-10", 23],
    ["new-york", "2024-11-03", 25],
    ["lord-howe", "2026-10-04", 23.5],
    ["lord-howe", "2026-04-05", 24.5],
  ]) {
    const c = TimeAtlasCities.find((c) => c.id === id),
      series = A.altitudeSeries(date, c);
    assert.equal(series.end - series.start, hours * 3600000);
    assert.equal(series.samples.length, hours * 12 + 1);
    assert.equal(series.samples[0].at, series.start);
    assert.equal(series.samples.at(-1).at, series.end);
    assert.equal(A.altitudeSeries(date, c), series);
    for (const sample of series.samples) {
      const pos = A.position(sample.at, c);
      assert.ok(Math.abs(sample.sun - pos.sun.alt) < 1e-9);
      assert.ok(Math.abs(sample.moon - pos.moon.alt) < 1e-9);
      assert.ok(Math.abs(sample.sun) <= 90 && Math.abs(sample.moon) <= 90);
    }
  }
});
test("altitude series evicts the least recently used day after 16 entries", () => {
  A.clear();
  const site = TimeAtlasCities[0];
  const first = A.altitudeSeries("2026-01-01", site);
  for (let i = 2; i <= 17; i++)
    A.altitudeSeries("2026-01-" + String(i).padStart(2, "0"), site);
  assert.notEqual(first, A.altitudeSeries("2026-01-01", site));
});

test("subsolar point, date line, geometric horizon and polar seasons", () => {
  for (const [date, declination] of [
    ["2026-03-20", 0],
    ["2026-06-21", 23.44],
    ["2026-12-21", -23.44],
  ]) {
    const at = Date.parse(date + "T12:00Z"),
      sun = A.subsolar(at);
    assert.equal(A.subsolar(at), sun);
    assert.ok(Math.abs(sun.lat - declination) < 0.3 && Math.abs(sun.lon) < 3);
    assert.ok(A.sunElevation(sun, sun) > 89.999);
    assert.ok(
      Math.abs(A.sunElevation({ lat: 0, lon: sun.lon + 90 }, sun)) < 1e-8,
    );
    assert.ok(
      Math.abs(A.sunElevation({ lat: 90, lon: 0 }, sun) - sun.lat) < 1e-8,
    );
    for (const c of TimeAtlasCities.filter((_, i) => i % 9 === 0))
      assert.ok(
        Math.abs(A.position(at, c).sun.alt - A.sunElevation(c, sun)) < 0.004,
      );
    assert.ok(Math.abs(A.subsolar(at - 43200000).lon) > 177);
  }
});
test("polar chart orientation, geometric crossings, polar seasons and repeated-time disambiguation", () => {
  const {
    polar,
    arcs,
    seasons,
    nearest,
  } = require("../../src/domain/paths.ts");
  assert.equal(polar(-1, 0, 0), null);
  assert.equal(polar(0, 0, 0).y, 24);
  assert.equal(polar(0, 90, 0).x, 276);
  assert.equal(polar(90, 180, 0).y, 150);
  const site = refs.find((r) => r.name === "tromso");
  assert.equal(arcs("2026-12-21", site, "sun").length, 0);
  assert.equal(arcs("2026-06-21", site, "sun").length, 1);
  assert.deepEqual(seasons(2026, "UTC"), [
    "2026-03-20",
    "2026-06-21",
    "2026-09-23",
    "2026-12-21",
  ]);
  for (const r of refs.slice(0, 8))
    for (const body of ["sun", "moon"]) {
      for (const arc of arcs(r.date, r, body))
        for (const p of arc) {
          assert.ok(
            p.alt >= 0 &&
              Math.abs(A.position(p.at, r)[body].alt - p.alt) < 0.00001,
          );
        }
    }
  const line = (t) => [
    { x: 0, y: 0, at: t },
    { x: 2, y: 0, at: t + 10 },
  ];
  assert.equal(nearest([line(5), line(100)], 1, 0, 110), 105);
});

test("the polar chart recovers a daylight arc shorter than one sampling step", () => {
  const { arcs } = require("../../src/domain/paths.ts");
  const date = "2026-12-21",
    site = { lat: 66.56, lon: 0, zone: "UTC" };
  const { samples } = A.altitudeSeries(date, site);
  assert.ok(samples.every((p) => p.sun < 0));
  const paths = arcs(date, site, "sun");
  assert.equal(paths.length, 1);
  const arc = paths[0];
  const duration = arc.at(-1).at - arc[0].at;
  assert.ok(duration > 0 && duration < 5 * 60000);
  assert.ok(arc.some((p) => p.alt > 0));
  for (const p of [arc[0], arc.at(-1)])
    assert.ok(Math.abs(A.position(p.at, site).sun.alt) < 0.00001);
});

test("lunar events belong to the civil day even when an arc crosses midnight", () => {
  const { arcs } = require("../../src/domain/paths.ts");
  const site = { lat: 51.5, lon: 0, zone: "Europe/London" };
  const first = A.lunar("2026-01-25", site);
  const second = A.lunar("2026-01-26", site);
  const boundary = Date.UTC(2026, 0, 26);
  assert.ok(first.rise && first.rise < boundary);
  assert.equal(first.set, null);
  assert.ok(second.set >= boundary && second.set < boundary + 86400000);
  assert.equal(A.lunar("2026-01-09", site).rise, null);
  const end = arcs("2026-01-25", site, "moon").at(-1).at(-1);
  const start = arcs("2026-01-26", site, "moon")[0][0];
  assert.ok(end.alt > 0 && end.at === boundary && start.at === boundary);
  assert.equal(end.alt, start.alt);
});

test("overview uses geometric solar crossings for one local date and preserves polar gaps", () => {
  const c = TimeAtlasCities.find((city) => city.id === "london");
  const day = "2026-03-29";
  const e = A.solar(day, c);
  const levels = A.lightTimes(day, c);
  for (const [name, altitude] of [
    ["nautical", -12],
    ["astronomical", -18],
    ["blue", -4],
    ["golden", 6],
  ]) {
    for (const at of [levels[name].rise, levels[name].set]) {
      assert.ok(at >= e.start && at < e.end);
      assert.ok(Math.abs(A.position(at, c).sun.alt - altitude) < 0.01);
    }
  }
  const pole = A.lightTimes("2026-06-21", { lat: 80, lon: 0, zone: "UTC" });
  assert.equal(pole.astronomical.rise, null);
  assert.equal(pole.blue.set, null);
});
test("card color at nautical crossings, civil midnight, polar days and DST", () => {
  const { cardColor, cardInk } = require("../../src/domain/card-color.ts");
  const { contrast } = require("../../src/domain/sky.ts");
  const cases = [
    ["new-york", "2026-03-08"],
    ["london", "2026-10-25"],
    ["singapore", "2026-06-21"],
  ];
  for (const dark of [false, true]) {
    const night = dark ? [23, 35, 63] : [22, 60, 96];
    const dawn = dark ? [77, 64, 43] : [247, 233, 201];
    const day = dark ? [37, 59, 80] : [228, 240, 255];
    const dusk = dark ? [80, 59, 54] : [243, 228, 216];
    for (const [id, date] of cases) {
      const c = TimeAtlasCities.find((city) => city.id === id);
      const ev = A.solar(date, c),
        tw = A.nautical(date, c);
      assert.deepEqual(cardColor(ev.rise, c, dark), dawn);
      assert.deepEqual(cardColor(ev.set, c, dark), dusk);
      assert.deepEqual(cardColor(tw.rise, c, dark), night);
      assert.deepEqual(cardColor(ev.start - 1, c, dark), cardColor(ev.start, c, dark));
      for (let at = ev.start; at < ev.end; at += 60000) {
        const bg = cardColor(at, c, dark);
        assert.ok(contrast(bg, cardInk(bg)) >= 4.5);
      }
    }
    const site = { zone: "Europe/Oslo", lat: 69.65, lon: 18.96 };
    assert.deepEqual(cardColor(Date.UTC(2026, 5, 21), site, dark), day);
    assert.deepEqual(cardColor(Date.UTC(2026, 11, 21), site, dark), night);
    assert.deepEqual(
      cardColor(Date.UTC(2026, 5, 21), { ...site, lat: 0 }, dark),
      night,
    );
    for (const at of [Date.UTC(1900, 0, 1, 12), Date.UTC(2100, 11, 31, 12)])
      assert.ok(cardColor(at, site, dark));
  }
});

test("next geocentric new and full moons use the selected instant, including phase boundaries", () => {
  const start = Date.UTC(2024, 0, 1);
  for (const [angle, date] of [[0, 11], [180, 25]]) {
    const hit = A.nextMoonPhase(start, angle);
    assert.ok(hit > start && hit < start + 35 * 86400000);
    assert.equal(new Date(hit).getUTCDate(), date);
    assert.ok(delta(A.phase(hit).angle, angle) < 0.01);
    assert.equal(A.nextMoonPhase(start + 3600000, angle), hit);
    assert.ok(Math.abs(A.nextMoonPhase(hit - 60000, angle) - hit) < 1000);
    const next = A.nextMoonPhase(hit + 60000, angle);
    assert.ok(next > hit + 27 * 86400000 && next < hit + 32 * 86400000);
  }
  assert.throws(() => A.nextMoonPhase(Date.UTC(1800, 0, 1), 0));
});
