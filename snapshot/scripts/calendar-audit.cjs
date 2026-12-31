// Optional build-time review only. Never merge comparison records into app data.
const fs = require("node:fs");
const path = require("node:path");
const Holidays = require("date-holidays");
const folder = process.argv[2];
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const version = read(
  path.resolve(
    path.dirname(require.resolve("date-holidays")),
    "../package.json",
  ),
).version;
if (version !== "3.40.1") throw Error("Review the comparison pin");
const calendar = new Holidays();
const countries = calendar.getCountries();
const index = read("public/holidays/index.json");
const na = new Set(read(folder + "/na").map((x) => x.countryCode));
const oh = new Set(read(folder + "/oh").map((x) => x.isoCode));
const areas = fs
  .readdirSync("public/holidays")
  .filter((x) => x.endsWith(".json") && x !== "index.json");
const summary = [
  "area\tcities\tNagerCountry\tOpenCountry\tcomparisonScope\tyearsWithPublic\tprimaryOnly\totherOnly\ttype\tobservedFlag\twork\testimated\tconflict",
];
const details = [
  "area\tyear\tquality\tscope\tissue\tlocalDate\tprimary\tcomparison",
];
for (const file of areas) {
  const { area, labels, years } = read("public/holidays/" + file);
  const [cc, sub] = area.split("-");
  const ids = Object.keys(index).filter((id) => index[id] === area);
  const scope = !countries[cc]
    ? "absent"
    : sub && !calendar.getStates(cc)?.[sub]
      ? "national-only"
      : "matched-code";
  const count = {
    primaryOnly: 0,
    otherOnly: 0,
    type: 0,
    observedFlag: 0,
    work: 0,
    estimated: 0,
    conflict: 0,
  };
  if (scope !== "absent")
    calendar.init(cc, scope === "matched-code" ? sub : undefined);
  let present = 0;
  for (const [year, { days, quality }] of Object.entries(years)) {
    const actual = new Map();
    const report = (issue, date = "", a = "", b = "") => {
      if (issue in count) count[issue]++;
      details.push([area, year, quality, scope, issue, date, a, b].join("\t"));
    };
    if (!["verified", "confirmed"].includes(quality)) report("unverified");
    if (scope !== "absent")
      for (const row of calendar.getHolidays(+year)) {
        // Use civil text, never the UTC start. Exclude timed and partial-day events.
        const [day, time] = row.date.split(" ");
        if (!day.startsWith(year + "-")) continue;
        const type =
          time !== "00:00:00" || row.end - row.start < 23 * 3600000
            ? "partial-day"
            : row.type;
        if (!actual.has(day)) actual.set(day, new Set());
        actual
          .get(day)
          .add(type === "public" && row.substitute ? "observed" : type);
      }
    const hasPublic = [...actual.values()].some(
      (s) => s.has("public") || s.has("observed"),
    );
    if (!hasPublic) report("no-comparable-public-list");
    else present++;
    for (const key of [
      ...new Set([...Object.keys(days), ...actual.keys()]),
    ].sort()) {
      const other = actual.get(key),
        types = [...(other || [])].sort().join(",");
      const label = labels[days[key]],
        kind = label?.[2] ?? "";
      const rest = other?.has("public") || other?.has("observed");
      const flag = (issue) => report(issue, key, kind, types);
      if (/[eb]/.test(label?.[3]?.flags ?? "")) flag("estimated");
      if (kind === "work") flag(rest ? "conflict" : "work");
      else if (!hasPublic || scope !== "matched-code") {
        if (kind || rest) flag("scope");
      } else if (kind && !rest) flag(other ? "type" : "primaryOnly");
      else if (!kind && rest) flag("otherOnly");
      else if (rest && (kind === "observed") !== other.has("observed"))
        flag("observedFlag");
      else if (!rest && other) flag("excluded-type");
    }
  }
  summary.push(
    [
      area,
      ids.join(",") || "fixture",
      +na.has(cc),
      +oh.has(cc),
      scope,
      present,
      ...Object.values(count),
    ].join("\t"),
  );
}
fs.writeFileSync(folder + "/differences.tsv", details.join("\n") + "\n");
console.log(summary.join("\n"));

// A deliberate subdivision probe. Compare public days only. PT-AC is PT-20.
// The two services use different keys and may disagree on Pentecost Monday.
const open = read(folder + "/ohpt");
for (const year of ["2026", "2027"]) {
  const nationwide = open.filter(
    (e) =>
      e.nationwide &&
      e.type === "Public" &&
      e.temporalScope === "FullDay" &&
      e.startDate.startsWith(year),
  );
  const azores = open.filter(
    (e) =>
      e.type === "Public" &&
      e.subdivisions?.some((s) => s.code === "PT-AC") &&
      e.startDate.startsWith(year),
  );
  const nager = read(folder + "/na" + year).filter((e) =>
    e.types.includes("Public"),
  );
  for (const area of ["PT", "PT-20"]) {
    const spec = "public/holidays/" + area + ".json";
    if (!fs.existsSync(spec)) continue;
    const primary = Object.keys(read(spec).years[year].days);
    for (const [source, other] of [
      [
        "OpenHolidays",
        [...nationwide, ...(area === "PT" ? [] : azores)].map(
          (e) => e.startDate,
        ),
      ],
      [
        "Nager",
        nager
          .filter((e) => e.global || e.counties?.includes(area))
          .map((e) => e.date),
      ],
    ]) {
      console.error(
        area,
        year,
        source,
        "primary only",
        primary.filter((d) => !other.includes(d)),
        "external only",
        other.filter((d) => !primary.includes(d)),
      );
    }
  }
}
