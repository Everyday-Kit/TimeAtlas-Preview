// Compare the actual built worker with a source calculation in the same ICU.
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync, readdirSync } from "node:fs";
import { annual } from "../src/domain/annual.ts";
import { version } from "./version.mjs";
const worker = readdirSync("dist/assets").find((f) =>
  f.startsWith("annual-worker-"),
);
const origin = "https://example.test/TimeAtlas/";
const vendor = readFileSync("dist/vendor/astronomy.browser.min.js", "utf8");
const location = new URL(origin + "assets/" + worker + "?v=" + version);
const messages = [];
const box = vm.createContext({
  Date,
  URL,
  location,
  setTimeout: () => {},
  postMessage: (m) => messages.push(m),
  importScripts: (url) => {
    assert.equal(url, origin + "vendor/astronomy.browser.min.js?v=" + version);
    vm.runInContext(vendor, box);
  },
});
box.self = box;
vm.runInContext(readFileSync("dist/assets/" + worker, "utf8"), box);
globalThis.Astronomy = box.Astronomy;
for (const lat of [0, 51.5, 90, -90]) {
  const job = {
    year: 2024,
    site: { lat, lon: 0, zone: "Europe/London" },
    id: 7,
  };
  box.onmessage({ data: job });
  const reply = messages.shift();
  assert.equal(reply.id, job.id);
  assert.deepEqual(structuredClone(reply.batch), annual(job).next().value);
}
console.log(
  "Offline worker and source solar intervals match, including both poles.",
);
