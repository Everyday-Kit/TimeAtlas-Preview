import { expandCalendar } from "../src/services/calendar-wire.mjs";
import { checkPerformance } from "./performance.mjs";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { version } from "./version.mjs";
assert.match(version, /^\d{6}-[1-9]\d*$/);
const read = (p, binary = false) =>
  readFileSync("dist/" + p, binary ? undefined : "utf8");
const sw = read("sw.js"),
  html = read("index.html"),
  web = JSON.parse(read("manifest.webmanifest"));
assert.equal(sw.split("\n")[0], 'const VERSION="' + version + '";');
const inventory = JSON.parse(sw.match(/^const manifest=(.*);$/m)[1]);
const base = "https://example.test/TimeAtlas/";
let total = 0;
const urls = new Set();
for (const [key, hash] of Object.entries(inventory)) {
  const url = new URL(key, base);
  assert.ok(url.href.startsWith(base));
  assert.equal(url.search, "?v=" + version);
  const body = readFileSync("dist/" + url.pathname.slice("/TimeAtlas/".length));
  total += body.length;
  assert.equal(createHash("sha256").update(body).digest("hex"), hash, key);
  urls.add(url.href);
}
const files = readdirSync("dist", { recursive: true }).filter(
  (p) => statSync("dist/" + p).isFile() && p !== "sw.js",
);
assert.equal(files.length, urls.size);
for (const file of files)
  assert.ok(urls.has(base + file + "?v=" + version), file);
assert.equal(
  Number(html.match(/time-atlas-package-bytes" content="(\d+)"/)[1]),
  total,
);
assert.ok(
  html.includes(
    'id="atlas-footer-version" class="atlas-version-link">' + version + "<",
  ),
);
assert.ok(html.includes('name="time-atlas-version" content="' + version + '"'));
for (const k of ["id", "scope", "start_url"]) assert.equal(web[k], "./");
function check(ref, from = base) {
  assert.ok(urls.has(new URL(ref, from).href), ref);
}
for (const i of web.icons) check(i.src);
for (const [, ref] of html.matchAll(
  /<(?:script|link)\b[^>]*(?:href|src)="([^"]+)"/g,
))
  check(ref);
for (const path of files.filter((p) => p.endsWith(".css")))
  for (const [, ref] of read(path).matchAll(/url\(["']?([^'")]+)/g))
    check(ref, base + path);
for (const file of files.filter(
  (p) => p.startsWith("assets/") && p.endsWith(".js"),
)) {
  for (const [, path] of read(file).matchAll(
    /["'](\.\/[\w.-]+\.(?:js|css)(?:\?[^"']*)?)["']/g,
  ))
    if (path !== "./sw.js") check(path, base + file);
}
for (const line of readFileSync("tests/fixtures/legacy.sha256", "utf8")
  .trim()
  .split("\n")) {
  const [digest, file] = line.split("  ");
  assert.equal(
    createHash("sha256").update(readFileSync(file)).digest("hex"),
    digest,
    file,
  );
}
const calendarIndex = JSON.parse(read("holidays/index.json"));
const sourceIndex = JSON.parse(
  readFileSync("public/holidays/index.json", "utf8"),
);
assert.deepEqual(Object.keys(calendarIndex), Object.keys(sourceIndex));
// Include comparative fixtures without a catalogue city (Scotland and Wales).
const packedAreas = new Map();
for (const file of files.filter((f) =>
  /^holidays\/(?!index\.)[^/]+\.json$/.test(f),
)) {
  const payload = JSON.parse(read(file));
  for (const data of payload.area ? [payload] : Object.values(payload)) {
    assert(!packedAreas.has(data.area), data.area);
    packedAreas.set(data.area, payload.area ? data : expandCalendar(data));
  }
}
for (const file of readdirSync("public/holidays")) {
  if (!file.endsWith(".json") || file === "index.json") continue;
  const area = file.slice(0, -5);
  assert.deepEqual(
    packedAreas.get(area),
    JSON.parse(readFileSync("public/holidays/" + file, "utf8")),
  );
  packedAreas.delete(area);
}
assert.equal(packedAreas.size, 0);
for (const [city, area] of Object.entries(sourceIndex)) {
  const route = calendarIndex[city];
  const file = Array.isArray(route) ? route[0] : route;
  const data = JSON.parse(read("holidays/" + file + ".json"));
  assert.equal((Array.isArray(route) ? data[area] : data).area, area);
}
const entry = read(files.find((f) => /^assets\/index-.*\.js$/.test(f)));
for (const path of files.filter(
  (p) => p.endsWith(".css") && !html.includes(p),
)) {
  assert.ok(
    entry.includes(path.slice(7)) && entry.includes("?v=" + version),
    "Missing deferred CSS " + path,
  );
}
console.log(
  "Verified",
  version,
  total,
  "bytes,",
  urls.size,
  "resources plus 20 baseline hashes",
);
checkPerformance(html, files, read, total);
