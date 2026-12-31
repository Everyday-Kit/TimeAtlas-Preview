import data from "../data/civil.json";
import type { Zone } from "./types";
import * as E from "./engine";

export const { version, first, last } = data;
export const zoneNames = Object.keys(data.zones);
const ids = new Map(Object.entries(data.zones)),
  links = new Map<string, string>(Object.entries(data.links));
export const canonical = (name: string) => links.get(name) ?? name;
export type Rule = { offset: number; dst: boolean };
export type Change = {
  at: number;
  before: Rule;
  after: Rule;
  delta: number;
  kind: "start" | "end" | "adjustment" | "metadata";
};
type Series = { initial: Rule; events: Change[]; offsets: number[] };
const decode = (code: number) => ({
  offset: Math.floor(code / 2),
  dst: !!(code & 1),
});
const series: Series[] = data.series.map((row) => {
  const initial = decode(row[1]!),
    events: Change[] = [],
    offsets = new Set([initial.offset]);
  let before = initial;
  for (let i = 2; i < row.length; i += 2) {
    const at = data.start + row[i]! * E.MIN,
      after = decode(row[i + 1]!),
      delta = after.offset - before.offset;
    events.push({
      at,
      before,
      after,
      delta,
      kind: !delta
        ? "metadata"
        : before.dst === after.dst
          ? "adjustment"
          : after.dst
            ? "start"
            : "end",
    });
    offsets.add(after.offset);
    before = after;
  }
  return { initial, events, offsets: [...offsets] };
});
function rules(z: Zone) {
  return series[ids.get(canonical(z.zone)) ?? -1];
}
function upper(events: Change[], at: number) {
  let lo = 0,
    hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (events[mid]!.at <= at) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
export function rule(z: Zone, at: number): Rule | undefined {
  if (z.fixedOffset != null) return { offset: z.fixedOffset, dst: false };
  const s = rules(z);
  if (!s || at < data.start || at >= data.end) return;
  return s.events[upper(s.events, at) - 1]?.after ?? s.initial;
}
export function changes(z: Zone, start: number, end: number, metadata = false) {
  const s = rules(z);
  if (!s || z.fixedOffset != null) return [];
  return s.events
    .slice(upper(s.events, start - 1), upper(s.events, end - 1))
    .filter((e) => metadata || e.delta);
}
export function next(z: Zone, at: number) {
  if (!rule(z, at)) return;
  return changes(z, at + 1, data.end).find(
    (e) => new Date(e.at).getUTCFullYear() <= last,
  );
}
export function wall(z: Zone, at: number) {
  const r = rule(z, at);
  return r ? E.inputValue(E.parts(at + r.offset * E.MIN, "UTC")) : undefined;
}
export function resolve(z: Zone, input: string) {
  const p = E.parseInput(input);
  if (!p || p.year < first || p.year > last) return [];
  const offsets =
    z.fixedOffset == null ? (rules(z)?.offsets ?? []) : [z.fixedOffset];
  return offsets
    .map((o) => E.utc(p) - o * E.MIN)
    .filter((at) => wall(z, at) === input)
    .sort((a, b) => a - b);
}
export const bounds = (year: number) =>
  [Date.UTC(year, 0), Date.UTC(year + 1, 0)] as const;
export function stateAt(z: Zone, ms: number) {
  const r = rule(z, ms);
  if (!r) return "unknown";
  const year = new Date(ms + r.offset * E.MIN).getUTCFullYear();
  if (year < first || year > last) return "unknown";
  const [a, b] = bounds(year);
  const seasonal = changes(z, a - E.DAY, b + E.DAY).some(
    (e) =>
      e.before.dst !== e.after.dst &&
      e.at + e.before.offset * E.MIN >= a &&
      e.at + e.before.offset * E.MIN < b,
  );
  return seasonal ? (r.dst ? "dst" : "standard") : "constant";
}
