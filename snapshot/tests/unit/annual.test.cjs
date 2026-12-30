const test = require("node:test"),
  assert = require("node:assert/strict"),
  vm = require("node:vm"),
  fs = require("node:fs");
global.Astronomy = vm.runInThisContext(
  "(function(){var exports,module,global,self={};" +
    fs.readFileSync("public/vendor/astronomy.browser.min.js", "utf8") +
    ";return self.Astronomy})()",
);
const { annual, calendar } = require("../../src/domain/annual.ts"),
  A = require("../../src/domain/astronomy.ts");
test("annual intervals, JPL sunrise and sunset references, DST, skipped day and prior valid day", () => {
  assert.equal(calendar(1900).length, 365);
  assert.equal(calendar(2000).length, 366);
  assert.throws(() => calendar(2101));
  const site = require("../fixtures/reference.json")[0];
  const rows = Array.from(annual({ id: 1, site, year: 2024 })).flat();
  assert.equal(rows.length, 366);
  const day = rows.find((d) => d.date === site.date);
  assert.ok(
    day.jump &&
      Math.abs(day.rise - site.rise) < 120000 &&
      Math.abs(day.set - site.set) < 120000,
  );
  for (const d of rows)
    assert.equal(
      d.duration,
      d.intervals.reduce((s, [a, b]) => s + b - a, 0),
    );
  assert.equal(A.solar(day.date, site).duration, day.duration);
  const apia = Array.from(
    annual({
      id: 2,
      site: { zone: "Pacific/Apia", lat: -13.83, lon: -171.75 },
      year: 2011,
    }),
  ).flat();
  assert.equal(apia.at(-2), null);
  assert.equal(apia.at(-1).change, apia.at(-1).duration - apia.at(-3).duration);
});
