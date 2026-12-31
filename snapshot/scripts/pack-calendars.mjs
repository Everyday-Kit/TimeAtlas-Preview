import { readFileSync, writeFileSync, unlinkSync, readdirSync } from "node:fs";

// Keep default cities independently addressable. Amortize round trips for
// other jurisdictions across bounded groups without changing source records.
export function packCalendars(dir) {
  const folder = dir + "holidays/";
  const index = JSON.parse(readFileSync(folder + "index.json", "utf8"));
  const standalone = new Set(["CN", "US-NY", "GB-ENG", "AU-NSW", "JP", "HK"]);
  const groups = {},
    routes = {};
  let bytes = 0,
    part = 0;
  for (const file of readdirSync(folder).sort()) {
    if (file === "index.json" || !file.endsWith(".json")) continue;
    const data = readFileSync(folder + file);
    const value = JSON.parse(data);
    if (
      value.area + ".json" !== file ||
      value.labelVersion !== 2 ||
      value.labels.some(([en, zh]) => !en.trim() || !zh.trim())
    )
      throw Error("Invalid calendar labels in " + file);
    if (standalone.has(value.area)) continue;
    value.packed = 1;
    for (const annual of Object.values(value.years))
      annual.days = Object.fromEntries(
        Object.entries(annual.days).map(([iso, index]) => [
          iso.slice(5),
          index,
        ]),
      );
    const size = Buffer.byteLength(JSON.stringify(value));
    if (bytes + size > 48000) {
      bytes = 0;
      part++;
    }
    const name = "batch-" + part;
    (groups[name] ??= {})[value.area] = value;
    routes[value.area] = name;
    bytes += size;
    unlinkSync(folder + file);
  }
  for (const [name, data] of Object.entries(groups))
    writeFileSync(folder + name + ".json", JSON.stringify(data));
  for (const [id, area] of Object.entries(index)) {
    if (routes[area]) index[id] = [routes[area], area];
  }
  writeFileSync(folder + "index.json", JSON.stringify(index));
}
