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
  assert.ok(
    total - geometry.length <= 1000000 && total <= 1330000,
    `Offline package grew to ${total} bytes`,
  );
  for (const name of ["daylight", "share-export", "sky-dialog"]) {
    const chunk = files.find(
      (file) => file.startsWith("assets/" + name + "-") && file.endsWith(".js"),
    );
    assert.ok(chunk && !html.includes(chunk), name + " should load on demand");
    assert.ok(
      entry.includes('import("./' + chunk.slice("assets/".length) + "?v="),
      name + " needs a versioned dynamic import",
    );
  }
  console.log(
    "Entry JS",
    bytes,
    "bytes,",
    gzip,
    "gzip. All optional chunks deferred.",
  );
}
