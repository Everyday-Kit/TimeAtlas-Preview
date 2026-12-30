// Run against a production build. Compress each file independently, as on HTTP.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
const dir = process.argv[2] ?? "dist";
let raw = 0,
  gzip = 0;
for (const file of readdirSync(dir, { recursive: true }).sort()) {
  const path = dir + "/" + file;
  if (!statSync(path).isFile() || file === "sw.js") continue;
  const data = readFileSync(path),
    transfer = gzipSync(data).length;
  console.log(file, data.length, transfer);
  raw += data.length;
  gzip += transfer;
}
console.log("Inventory", raw, gzip);
