import * as C from "../domain/civil";
import { MIN, offsetLabel } from "../domain/engine";
import type { Zone } from "../domain/types";
import { el, button } from "./elements";
import { t } from "./dom";
export const stamp = (at: number) =>
  new Date(at).toISOString().slice(0, 16).replace("T", " ");
export const note = () =>
  "IANA " +
  C.version +
  " · " +
  C.first +
  "–" +
  C.last +
  t(
    " · Actual rules. Future dates may change.",
    " · 实际规则，未来日期可能调整。",
  );
export function status(z: Zone, ms: number) {
  const r = C.rule(z, ms), s = C.stateAt(z, ms);
  const row = el("div", "", "clock-current");
  const value = el("strong", s === "unknown" || !r
    ? t("Unknown · outside coverage", "未知 · 超出覆盖范围")
    : stateLabel(s) + " · UTC" + offsetLabel(r.offset));
  row.append(el("small", t("Selected Time", "所选时刻")), value);
  return row;
}
export const palette = {
  dst: "#e4a445",
  standard: "#38688f",
  constant: "#a8b1ba",
  unknown: "#80638b",
};
export function stateLabel(s: keyof typeof palette) {
  return {
    dst: t("DST", "夏令时"),
    standard: t("Standard", "标准时"),
    constant: t("No Switch", "无切换"),
    unknown: t("Unknown", "未知"),
  }[s];
}
// Use wall-clock values on either side of the same UTC instant.
export function eventRow(e: C.Change, next = false) {
  const before = stamp(e.at + e.before.offset * MIN),
    after = stamp(e.at + e.after.offset * MIN);
  const date = new Date(e.at + e.before.offset * MIN);
  const day = new Intl.DateTimeFormat(t("en-GB", "zh-CN"), {
    timeZone: "UTC", year: next || before.slice(0,10) !== after.slice(0,10) ? "numeric" : undefined,
    month: t("short", "numeric") as "short" | "numeric", day: "numeric",
  }).format(date);
  const change = Math.abs(e.delta), h = Math.floor(change / 60), m = change % 60;
  const delta = (e.delta < 0 ? "−" : e.delta > 0 ? "+" : "") +
    (h ? h + t("h", "时") : "") + (m || !h ? m + t("m", "分") : "");
  const kind = e.kind === "adjustment" ? t("Offset Change", "时差调整")
    : e.kind === "metadata" ? t("Rule Change", "规则变更")
    : stateLabel(e.after.dst ? "dst" : "standard");
  const box = el("details", "", "clock-change" + (next ? " clock-next" : ""));
  const summary = el("summary", "", "clock-change-row");
  const left = el("span"), middle = el("span");
  left.append(el("strong", day), el("small", kind));
  middle.append(el("strong", before.slice(11) + " → " +
    (before.slice(0,10) === after.slice(0,10) ? "" : after.slice(0,10) + " ") + after.slice(11)),
    el("small", "UTC" + offsetLabel(e.before.offset) + " → " + offsetLabel(e.after.offset)));
  const amount = el("strong", delta);
  amount.style.color = e.delta > 0 ? "var(--clock-forward)" : e.delta < 0 ? "var(--clock-back)" : "inherit";
  summary.append(left, middle, amount);
  if (next) summary.prepend(el("small", t("Next Change", "下次变更"), "clock-next-label"));
  box.append(summary, el("small", stamp(e.at) + " UTC · " + t("Exact Transition", "精确变更时刻")));
  return box;
}
export function upcoming(z: Zone, at: number) {
  const change = C.next(z, at);
  return change ? eventRow(change, true)
    : el("p", C.rule(z, at) ? t("No later change in coverage", "覆盖期内无后续调整")
        : t("No rule data at selected time", "所选时刻无规则数据"), "hint");
}
export function dataNote(prefix = "") {
  const details = el("details", "", "clock-note");
  details.append(el("summary", t("Data Notes", "数据说明")), el("small", prefix + note()));
  return details;
}
export function yearNav(year: number, set: (y: number) => void) {
  const nav = el("div", "", "duration-actions");
  nav.append(
    button(
      "‹",
      () => set(year - 1),
      t("Previous Year", "上一年"),
      year <= C.first,
    ),
    el("strong", String(year)),
    button("›", () => set(year + 1), t("Next Year", "下一年"), year >= C.last),
  );
  return nav;
}
