import {
  bounds,
  changes,
  rule,
  first,
  last,
  version,
  type Change,
} from "./civil";
import type { Zone } from "./types";
import { offsetLabel } from "./engine";

export type Step = { at: number; from: number; to: number };
export function difference(base: Zone, city: Zone, at: number) {
  const a = rule(base, at),
    b = rule(city, at);
  if (a && b) return b.offset - a.offset;
}
export function forecast(base: Zone, city: Zone, year: number) {
  if (year < first || year > last) return;
  const [start, end] = bounds(year),
    initial = difference(base, city, start - 1);
  if (initial === undefined) return;
  const times = new Set(
    [...changes(base, start, end), ...changes(city, start, end)].map(
      (e) => e.at,
    ),
  );
  const steps: Step[] = [];
  for (const at of [...times].sort((a, b) => a - b)) {
    const from = difference(base, city, at - 1)!,
      to = difference(base, city, at)!;
    if (from !== to) steps.push({ at, from, to });
  }
  return { initial, steps };
}
export type EventRecord = { zone: string; e: Change };
const date = (at: number) =>
  new Date(at).toISOString().replace(/[-:]/g, "").replace(".000", "");
function fold(line: string) {
  const encoder = new TextEncoder();
  let n = 0,
    result = "";
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    if (n + size > 75) {
      result += "\r\n ";
      n = 1;
    }
    result += ch;
    n += size;
  }
  return result;
}
export function calendarText(records: EventRecord[], cn: boolean, now: number) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Everyday Kit//TimeAtlas//EN",
    "CALSCALE:GREGORIAN",
  ];
  const seen = new Set<string>();
  for (const { zone, e } of records) {
    const uid =
      zone.replaceAll("/", "-") +
      "-" +
      e.at +
      "@timeatlas.everyday-kit.github.io";
    if (seen.has(uid)) continue;
    seen.add(uid);
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + uid,
      "DTSTAMP:" + date(Math.floor(now / 1000) * 1000),
      "DTSTART:" + date(e.at),
      "SUMMARY:" +
        zone +
        (cn ? " 时钟变更 " : " Clock change ") +
        offsetLabel(e.delta),
      "DESCRIPTION:UTC" +
        offsetLabel(e.before.offset) +
        " → UTC" +
        offsetLabel(e.after.offset) +
        " · IANA " +
        version +
        (cn ? " · 未来规则可能调整" : " · Future rules may change"),
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }
  return [...lines, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
