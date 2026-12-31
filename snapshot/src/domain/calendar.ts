import { plain, type Profile, type ReadView } from "./types";
import { parseInput } from "./engine";

export interface Exception {
  id: string;
  name: string;
  start: string;
  end: string;
  type: "off" | "work";
}
export interface Calendar {
  holidays: boolean;
  adjustments: boolean;
  entries: Exception[];
}
export type Calendars = Record<string, Calendar>;
type LabelMetadata = {
  en?: string;
  zh?: string;
  flags?: string;
  short?: [string, string];
};
export type Label = [
  string,
  string,
  "public" | "observed" | "work",
  LabelMetadata?,
];
export interface Dataset {
  labelVersion: 2;
  area: string;
  source: string;
  updated: string;
  labels: Label[];
  limit?:
    | "transfers"
    | "regional"
    | "employer"
    | "announcements"
    | "lunar"
    | "suspension"
    | "statutory";
  ref?: string;
  years: Record<
    string,
    {
      quality: "confirmed" | "verified" | "rules" | "partial" | "unknown";
      source?: string;
      supplement?: string;
      correction?: string;
      checked?: string[];
      fixed?: string[];
      suspended?: [string, string];
      days: Record<string, number>;
    }
  >;
}
export type Schedule = ReadView<Profile> & {
  calendar?: ReadView<Calendar>;
  data?: Dataset;
  pending?: boolean;
  city?: string;
  defaultDays?: boolean;
};
export const emptyCalendar = (): Calendar => ({
  holidays: true,
  adjustments: true,
  entries: [],
});
export function validateCalendar(value: unknown): Calendar {
  if (
    !plain(value) ||
    typeof value.holidays !== "boolean" ||
    typeof value.adjustments !== "boolean" ||
    !Array.isArray(value.entries) ||
    value.entries.length > 2000
  )
    throw Error("calendar");
  const entries: Exception[] = [],
    ids = new Set<string>();
  for (const e of value.entries) {
    if (
      !plain(e) ||
      typeof e.id !== "string" ||
      !e.id ||
      e.id.length > 80 ||
      ids.has(e.id) ||
      typeof e.name !== "string" ||
      !e.name.trim() ||
      e.name.length > 120 ||
      (e.type !== "work" && e.type !== "off") ||
      typeof e.start !== "string" ||
      typeof e.end !== "string" ||
      !parseInput(e.start + "T00:00") ||
      !parseInput(e.end + "T00:00") ||
      e.start > e.end
    )
      throw Error("entry");
    if (
      entries.some(
        (a) =>
          a.type !== e.type &&
          a.start <= String(e.end) &&
          a.end >= String(e.start),
      )
    )
      throw Error("overlap");
    ids.add(e.id);
    entries.push({
      id: e.id,
      name: e.name.trim(),
      type: e.type,
      start: e.start,
      end: e.end,
    });
  }
  return { holidays: value.holidays, adjustments: value.adjustments, entries };
}
export function validateCalendars(
  input: unknown,
  has: (id: string) => boolean,
): Calendars {
  if (!plain(input)) throw Error("calendars");
  return Object.fromEntries(
    Object.entries(input).map(([id, c]) => {
      if (!has(id)) throw Error("city");
      return [id, validateCalendar(c)];
    }),
  );
}
export function weekdays(id: string, year = 2026) {
  if (
    ["cairo", "riyadh", "doha", "jerusalem", "dhaka", "kabul"].includes(id) ||
    (id === "dubai" && year < 2022)
  )
    return [0, 1, 2, 3, 4];
  if (id === "tehran") return [0, 1, 2, 3, 4, 6];
  if (id === "kathmandu") return [0, 1, 2, 3, 4, 5];
  return [1, 2, 3, 4, 5];
}
export function resolveDay(key: string, pr: Schedule) {
  const { data, calendar: c } = pr,
    year = key.slice(0, 4),
    y = data?.years[year];
  const k = y?.days[key],
    label = k === undefined ? undefined : data?.labels[k];
  const custom = c?.entries.filter((e) => e.start <= key && key <= e.end);
  const manual = custom?.[0]?.type;
  const official =
    label?.[2] === "work"
      ? c?.adjustments !== false
        ? "work"
        : undefined
      : label && c?.holidays !== false
        ? "off"
        : undefined;
  const forced = manual ?? official;
  const days = pr.defaultDays ? weekdays(pr.city!, +year) : pr.days;
  const working = forced
    ? forced === "work"
    : days.includes(new Date(key + "T00:00Z").getUTCDay());
  // Annual scope and the evidence for this particular decision are independent.
  const md = key.slice(5, 7) + key.slice(8);
  const suspended =
    y?.suspended && y.suspended[0] <= key && key <= y.suspended[1];
  const disabled = c && !c.holidays && !c.adjustments;
  const certain = y?.quality === "confirmed" || y?.quality === "verified";
  const checked = certain || y?.checked?.includes(md) || y?.fixed?.includes(md);
  const tentative = official && /[eb]/.test(label?.[3]?.flags ?? "");
  function decision() {
    if (manual) return "manual";
    if (disabled || (label && !official)) return "schedule";
    if (suspended) return "suspended";
    if (tentative) return "tentative";
    if (official === "work") return "adjustment";
    if (official && label?.[2] === "observed") return "observed";
    if (official && y?.fixed?.includes(md)) return "fixed";
    if (official) return checked ? "official" : "rule";
    if (certain) return "schedule";
    return y?.quality === "rules" ? "projection" : "fallback";
  }
  const basis = decision();
  const known = basis !== "fallback" && basis !== "tentative";
  const estimated =
    !known || basis === "projection" || (!manual && !!official && !checked);
  return {
    working,
    forced,
    known,
    estimated,
    basis,
    label,
    custom,
    manual,
    quality: y?.quality ?? "unknown",
  };
}
// Advance a Gregorian date label, never the actual timeline instant.
export function shiftDate(key: string, days: number) {
  const d = new Date(key + "T00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function countdown(key: string, pr: Schedule) {
  const today = resolveDay(key, pr);
  if (!today.known) return;
  let estimated = today.estimated;
  for (let days = 1; days <= 3660; days++) {
    const target = resolveDay(shiftDate(key, days), pr);
    if (!target.known) return;
    estimated ||= target.estimated;
    if (today.working !== target.working)
      return { days, work: target.working, estimated };
  }
}
