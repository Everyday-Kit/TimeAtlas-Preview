import { version } from "./version.mjs";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";

// Deterministic gates. Browser wall times are reported separately.
export function checkPerformance(html, files, read, total) {
  const startup = [
    ...html.matchAll(
      /<(?:script|link)\b[^>]*(?:src|href)="\.\/([^"?]+\.js)\?/g,
    ),
  ].map((match) => match[1]);
  assert.equal(startup.length, 1, "Expected a single startup JS file");
  const entry = read(startup[0]);
  const bytes = Buffer.byteLength(entry),
    gzip = gzipSync(entry).length;
  assert.ok(
    bytes <= 210000 && gzip <= 82000,
    `Entry JS grew to ${bytes} bytes (${gzip} gzip)`,
  );
  // Retain the original limit for the application; budget the ODbL database independently.
  const geometry = read("zones.bin", true);
  assert.ok(
    geometry.length <= 330000 && gzipSync(geometry).length <= 305000,
    "Geometry budget",
  );
  // Keep the app and geography budgets. Meter the offline IANA table separately.
  const dataFile = files.find(
    (path) => path.startsWith("assets/tzdb-") && path.endsWith(".js"),
  );
  assert.ok(
    dataFile && !entry.includes(dataFile.slice(7)) && !html.includes(dataFile),
  );
  const data = read(dataFile, true),
    dataGzip = gzipSync(data).length;
  assert.ok(
    data.length <= 28000 && dataGzip <= 12000,
    "Offline civil rules budget",
  );
  // Allow bounded offline feature-growth headroom; keep startup and independent data limits.
  // Chinese region names are a separately bounded, deferred CLDR data asset.
  const localeFile = files.find((p) => /^assets\/zone-names-.*\.js$/.test(p));
  assert.ok(
    localeFile &&
      !entry.includes(localeFile.slice(7)) &&
      !html.includes(localeFile),
  );
  const locale = [read(localeFile, true), read("zone-names-LICENSE.txt", true)];
  const localeBytes = locale.reduce((n, b) => n + b.length, 0);
  const localeGzip = locale.reduce((n, b) => n + gzipSync(b).length, 0);
  assert.ok(
    localeBytes <= 19000 && localeGzip <= 11000,
    "Region translation budget",
  );
  const holidays = files.filter((p) => p.startsWith("holidays/"));
  const holidayBytes = holidays.reduce((n, p) => n + read(p, true).length, 0);
  const holidayGzip = holidays.reduce(
    (n, p) => n + gzipSync(read(p, true)).length,
    0,
  );
  assert.ok(
    holidays.includes("holidays/index.json") &&
      holidayBytes <= 600000 &&
      holidayGzip <= 150000,
    "Holiday data budget",
  );
  console.log(
    "Holidays",
    holidayBytes,
    holidayGzip,
    "geometry",
    geometry.length,
    gzipSync(geometry).length,
    "civil",
    data.length,
    dataGzip,
    "names",
    localeBytes,
    localeGzip,
  );
  const appBytes =
    total - geometry.length - data.length - localeBytes - holidayBytes;
  assert.ok(
    appBytes <= 1100000 &&
      total - data.length - localeBytes - holidayBytes <= 1430000,
    `Offline package grew to ${total} bytes (application: ${appBytes}, geography: ${geometry.length}, civil rules: ${data.length})`,
  );
  const compressed = files.reduce(
    (sum, path) => sum + gzipSync(read(path, true)).length,
    0,
  );
  assert.ok(
    compressed - dataGzip - localeGzip - holidayGzip <= 840000,
    "Full offline gzip budget",
  );
  const deferred = (name) => {
    const chunk = files.find(
      (f) => f.startsWith("assets/" + name + "-") && f.endsWith(".js"),
    );
    assert.ok(chunk && !html.includes(chunk), name + " should load on demand");
    return chunk;
  };
  for (const [name, source] of [
    ["daylight", entry],
    ["share-export", entry],
    ["share-qr", entry],
    ["qr-image", entry],
    ["sky-dialog", entry],
    ["annual-chart", read(deferred("sky-dialog"))],
    ["zone-layer", read(deferred("daylight"))],
  ]) {
    const chunk = deferred(name);
    assert.ok(
      source.includes('import("./' + chunk.slice(7) + "?v="),
      name + " needs a versioned dynamic import",
    );
  }
  assert.ok(
    !/zones\.bin|annual-worker-|annual-chart-|zone-layer-|new Worker\(/.test(
      entry,
    ),
    "Heavy work leaked into entry",
  );
  assert.ok(!html.includes("modulepreload"));
  const annual = read(deferred("annual-chart"));
  assert.ok(
    annual.includes(deferred("annual-worker").slice(7)) &&
      annual.includes('+"?v=' + version + '"'),
  );
  assert.ok(read(deferred("zone-layer")).includes("zones.bin?v=" + version));
  assert.ok(read(deferred("daylight")).includes("zones.bin?v=" + version));
  console.log("Total gzip", compressed);
  console.log(
    "Entry JS",
    bytes,
    "bytes,",
    gzip,
    "gzip. All optional chunks deferred.",
  );
}
