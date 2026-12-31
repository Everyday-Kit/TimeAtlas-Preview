import * as C from "./civil";
import * as E from "./engine";
import type { Clock } from "./types";
export type Catalog = ReadonlyMap<string, Clock>;
export const types = [
  "general",
  "flight",
  "layover",
  "transport",
  "waiting",
  "rest",
  "custom",
] as const;
export type Kind = (typeof types)[number];
export const labels: Record<Kind, [string, string]> = {
  general: ["General", "普通时段"],
  flight: ["Flight", "航班"],
  layover: ["Layover", "转机"],
  transport: ["Transport", "交通"],
  waiting: ["Waiting", "等待"],
  rest: ["Rest", "休息"],
  custom: ["Custom", "自定义"],
};
export type Point = {
  id: number;
  city: string;
  name: string;
  time: string;
  fold?: number;
  plus?: number;
  kind: Kind;
  custom: string;
};
export type Draft = { independent: boolean; blocks: Point[][] };
export const point = (id: number, city: string, time: string): Point => ({
  id,
  city,
  name: "",
  time,
  kind: "general",
  custom: "",
});
export const maxPoints = 200,
  maxMinutes = 120000000;
export const category = (p: Point, cn: boolean) =>
  p.kind === "custom" ? p.custom : labels[p.kind][+cn]!;
export const modes = [
  ["Continuous Timeline", "连续时间轴"],
  ["Independent Intervals", "独立时段"],
];
export const modeName = (d: Draft, cn: boolean) => modes[+d.independent]![+cn]!;
export const offset = (c: Clock, at: number) =>
  C.rule(c, at)?.offset ?? E.effective(at, c, true);
export const timeAt = (c: Clock, at: number) =>
  C.wall(c, at) ?? E.inputValue(E.local(at, c, true));
export function choices(c: Clock, time: string) {
  const p = E.parseInput(time);
  if (!p) return [];
  return p.year >= C.first && p.year <= C.last
    ? C.resolve(c, time)
    : E.fromWall(p, c, true);
}
export function absolute(p: Point, c: Clock, at: number) {
  p.time = timeAt(c, at);
  delete p.plus;
  if (choices(c, p.time).length > 1) p.fold = offset(c, at);
  else delete p.fold;
}
export function initial(c: Clock, ms: number, independent = false): Draft {
  const block = [0, 1].map((i) => {
    const p = point(i, c.id, "");
    absolute(p, c, Math.floor(ms / E.MIN) * E.MIN + i * 60 * E.MIN);
    return p;
  });
  return { independent, blocks: [block] };
}
export type Fault =
  | "date"
  | "gap"
  | "fold"
  | "negative"
  | "duration"
  | "anchor"
  | "custom"
  | "zone";
export type Result = { p: Point; at?: number; elapsed?: number; error?: Fault };
export function calculate(d: Draft, catalog: Catalog) {
  const rows: Result[][] = [],
    totals = new Map<string, { p: Point; minutes: number }>(),
    ranges: [number, number][] = [];
  let valid = true,
    sum = 0;
  for (const block of d.blocks) {
    const row: Result[] = [];
    rows.push(row);
    for (const p of block) {
      const c = catalog.get(p.city),
        prev = row.at(-1),
        r: Result = { p };
      row.push(r);
      if (!c) r.error = "zone";
      else if (p.plus !== undefined) {
        if (!Number.isSafeInteger(p.plus) || p.plus < 0 || p.plus > maxMinutes)
          r.error = "duration";
        else if (prev?.at === undefined) r.error = "anchor";
        else {
          const at = prev.at + p.plus * E.MIN;
          if (!E.parseInput(timeAt(c, at))) r.error = "duration";
          else r.at = at;
        }
      } else {
        const list = choices(c, p.time);
        if (!list.length) r.error = E.parseInput(p.time) ? "gap" : "date";
        else if (list.length === 1 && p.fold === undefined) r.at = list[0];
        else {
          r.at = list.find((at) => offset(c, at) === p.fold);
          if (r.at === undefined) r.error = "fold";
        }
      }
      if (prev && prev.at !== undefined && r.at !== undefined) {
        const minutes = (r.at - prev.at) / E.MIN;
        if (minutes < 0) r.error = "negative";
        else if (p.kind === "custom" && !p.custom.trim()) r.error = "custom";
        else {
          r.elapsed = minutes;
          sum += minutes;
          ranges.push([prev.at, r.at]);
          const key = p.kind === "custom" ? "custom:" + p.custom : p.kind;
          totals.set(key, {
            p,
            minutes: (totals.get(key)?.minutes ?? 0) + minutes,
          });
        }
      }
      if (r.error) valid = false;
    }
  }
  let end = -Infinity,
    occupied = 0;
  ranges.sort((a, b) => a[0] - b[0]);
  for (const [a, b] of ranges) {
    occupied += Math.max(0, b - Math.max(a, end)) / E.MIN;
    end = Math.max(end, b);
  }
  const span = ranges.length ? (end - ranges[0]![0]) / E.MIN : 0;
  return {
    rows,
    summary: valid
      ? {
          sum,
          totals: [...totals.values()],
          span,
          idle: span - occupied,
          overlap: sum > occupied,
        }
      : null,
  };
}
// Preserve metadata only for unchanged ordered pairs. A relative point moved
// to first position becomes its prior instant, never an unanchored duration.
export function rearrange(d: Draft, list: Point[], catalog: Catalog) {
  const old = d.blocks[0]!,
    rows = calculate(d, catalog).rows[0]!;
  const first = list[0]!;
  if (first.plus !== undefined) {
    const at = rows.find((r) => r.p === first)?.at;
    if (at === undefined) return false;
    absolute(first, catalog.get(first.city)!, at);
  }
  for (const [i, p] of list.entries()) {
    const index = old.indexOf(p);
    if (!i || index < 1 || old[index - 1] !== list[i - 1]) {
      p.kind = "general";
      p.custom = "";
    }
  }
  d.blocks = [list];
  return true;
}
