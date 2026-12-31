import { packCalendars } from "./pack-calendars.mjs";
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import ts from "typescript";
import { version } from "./version.mjs";
const dir = "dist/";
packCalendars(dir);
const files = readdirSync(dir, { recursive: true })
  .filter((p) => statSync(dir + p).isFile() && p !== "sw.js")
  .sort();
const read = (p) => readFileSync(dir + p, "utf8"),
  write = (p, s) => writeFileSync(dir + p, s);
const suffix = "?v=" + version;
const manifest = JSON.parse(read("manifest.webmanifest"));
for (const icon of manifest.icons) icon.src += suffix;
write("manifest.webmanifest", JSON.stringify(manifest));
for (const css of files.filter((p) => p.endsWith(".css"))) {
  write(
    css,
    read(css).replace(
      /url\((['"]?)([^)'"]+)\1\)/g,
      (_, q, url) => "url(" + q + url + suffix + q + ")",
    ),
  );
}
// Rollup generates relative edges in both directions for lazy chunks that
// import shared code. Every edge must use the same URL as the entry script.
for (const js of files.filter(
  (p) => p.startsWith("assets/") && p.endsWith(".js"),
)) {
  write(
    js,
    read(js).replace(
      /(["'])(\.\/([\w.-]+\.(?:js|css)))\1/g,
      (match, quote, url, name) =>
        files.includes("assets/" + name) ? quote + url + suffix + quote : match,
    ),
  );
}
let html = read("index.html").replace(
  /(src|href)="(\.\/assets\/[^"?]+)"/g,
  '$1="$2' + suffix + '"',
);
if (!html.includes('content="' + version + '"'))
  throw Error("Build version mismatch");
write("index.html", html);
const bytes = files.reduce((sum, p) => sum + statSync(dir + p).size, 0);
write(
  "index.html",
  html.replace(
    'content="0000000000"',
    'content="' + String(bytes).padStart(10, "0") + '"',
  ),
);
// The worker visits manifest entries in insertion order. Start large transfers
// first so small ones can finish in parallel under the three-request limit.
// Use the existing lexical order to break ties deterministically.
const bySize = [...files].sort(
  (a, b) => statSync(dir + b).size - statSync(dir + a).size,
);
const hashes = Object.fromEntries(
  bySize.map((p) => [
    "./" + p + suffix,
    createHash("sha256")
      .update(readFileSync(dir + p))
      .digest("hex"),
  ]),
);
const worker = ts
  .transpileModule(readFileSync("src/worker/sw.ts", "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      removeComments: true,
    },
  })
  .outputText.replace(/export \{\};?\s*$/, "");
write(
  "sw.js",
  "const VERSION=" +
    JSON.stringify(version) +
    ";\nconst manifest=" +
    JSON.stringify(hashes) +
    ";\n" +
    worker,
);
console.log(version, files.length, bytes);
