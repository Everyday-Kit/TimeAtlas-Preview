import * as E from "../domain/engine";
import { compactDateText } from "../domain/preferences";
import type { Wall } from "../domain/types";
import type { Clock } from "../domain/types";
import { bounds, changes, first, last, rule } from "../domain/civil";
import { offsetLabel } from "../domain/engine";
import { difference, forecast, type Step } from "../domain/forecast";
import { el } from "./elements";
import { t, svg, zh } from "./dom";
import type { MapPorts } from "./daylight-panel";
import { dataNote, note, stamp, status, yearNav } from "./clock-labels";
const yearOf = (ms: number) =>
  Math.max(first, Math.min(last, new Date(ms).getUTCFullYear()));
const diff = (n?: number) =>
  n === undefined ? t("Unknown", "未知") : offsetLabel(n);
function axis() {
  const axis = el("div", "", "forecast-axis");
  for (let m = 1; m <= 12; m++) axis.append(el("span", String(m)));
  return axis;
}
function chart(
  year: number,
  initial: number,
  steps: Step[],
  [start, end]: readonly number[] = bounds(year),
) {
  if (start === undefined || end === undefined) throw Error("year");
  const plot = svg("svg", {
    viewBox: "0 0 600 34",
    preserveAspectRatio: "none",
    "aria-hidden": true,
  });
  const values = [initial, ...steps.map((e) => e.to)],
    low = Math.min(...values),
    high = Math.max(...values);
  const y = (v: number) =>
    high === low ? 17 : 27 - (20 * (v - low)) / (high - low);
  let d = "M0 " + y(initial);
  for (const e of steps) {
    const at = (600 * (e.at - start)) / (end - start);
    d += " H" + at + " V" + y(e.to);
    plot.append(
      svg("circle", { cx: at, cy: y(e.to), r: 3, fill: "currentColor" }),
    );
  }
  plot.append(
    svg("path", {
      d: d + " H600",
      stroke: "currentColor",
      "stroke-width": 2,
      "vector-effect": "non-scaling-stroke",
      fill: "none",
    }),
  );
  const strip = el("div", "", "forecast-strip");
  strip.append(plot);
  for (let i = 1; i < 12; i++) {
    const grid = el("i");
    grid.style.left = ((Date.UTC(year, i) - start) * 100) / (end - start) + "%";
    strip.append(grid);
  }
  return strip;
}
function cursor(host: HTMLElement, year: number, ms: number) {
  const [a, b] = bounds(year);
  host.style.setProperty(
    "--selected",
    ms >= a && ms < b ? (100 * (ms - a)) / (b - a) + "%" : "-5px",
  );
}
export function cityYear(
  box: HTMLElement,
  c: Clock,
  ms: number,
  year: number,
  clockLabel: (p: Wall) => string,
) {
  const boundary = (y: number) => {
    const nominal = Date.UTC(y, 0);
    const r = rule(c, nominal - E.DAY);
    if (!r) return;
    let start = nominal - r.offset * E.MIN;
    for (const change of changes(c, nominal - E.DAY, nominal + E.DAY, true)) {
      if (change.at >= start) break;
      start = Math.max(change.at, nominal - change.after.offset * E.MIN);
    }
    return start;
  };
  const a = boundary(year),
    b = boundary(year + 1);
  box.replaceChildren(status(c, ms));
  const initial = a === undefined ? undefined : rule(c, a);
  if (
    a === undefined ||
    b === undefined ||
    !initial ||
    !rule(c, b - 1) ||
    year < first ||
    year > last
  ) {
    box.append(
      el("p", t("Outside rule coverage", "超出规则覆盖范围")),
      dataNote(),
    );
    return;
  }
  const items = changes(c, a, b, true);
  const plot = chart(
    year,
    initial.offset,
    items.map((e) => ({ at: e.at, from: e.before.offset, to: e.after.offset })),
    [a, b],
  );
  plot.style.setProperty(
    "--selected",
    ms >= a && ms < b ? ((ms - a) * 100) / (b - a) + "%" : "-5px",
  );
  box.append(
    el(
      "strong",
      t("Start of Year · UTC", "年初 · UTC") + offsetLabel(initial.offset),
    ),
    axis(),
    plot,
  );
  for (const e of items) {
    const stampLocal = (offset: number, at: number) => {
      const wall = E.parts(e.at + offset * E.MIN, "UTC");
      let abbr = "";
      if (c.fixedOffset === undefined && E.offset(at, c.zone) === offset) {
        const name = new Intl.DateTimeFormat("en-US", {
          timeZone: c.zone,
          timeZoneName: "short",
        })
          .formatToParts(at)
          .find((x) => x.type === "timeZoneName")?.value;
        if (name && !name.startsWith("GMT")) abbr = name + " ";
      }
      return (
        compactDateText(wall, year, zh()) +
        " " +
        clockLabel(wall) +
        " · " +
        abbr +
        "UTC" +
        offsetLabel(offset)
      );
    };
    const d = Math.abs(e.delta);
    const delta =
      (e.delta < 0 ? "−" : e.delta > 0 ? "+" : "") +
      (d >= 60 ? Math.floor(d / 60) + t("h", "时") : "") +
      (d % 60 || !d ? (d % 60) + t("m", "分") : "");
    const row = el("div", "", "holiday-row");
    row.append(
      el("strong", delta),
      el("span", stampLocal(e.before.offset, e.at - 1)),
      el("span", "→ " + stampLocal(e.after.offset, e.at)),
    );
    box.append(row);
  }
  if (!items.length)
    box.append(el("p", t("No change this year.", "本年度无变更。"), "hint"));
  box.append(
    dataNote(t("Local year · actual rules · ", "当地年度 · 实际规则 · ")),
  );
}
export function groupForecast(ports: MapPorts) {
  const { state, clock, name } = ports;
  const section = el("details"),
    heading = el("summary"),
    body = el("div", "", "forecast");
  section.append(heading, body);
  let ms = 0,
    year = 0,
    key = "",
    manual = false;
  const labels = new Map<Clock, HTMLElement>();
  function draw() {
    labels.clear();
    const base = clock(state.home),
      events = new Map<number, string[]>();
    const nav = yearNav(year, (y) => {
      year = y;
      manual = true;
      draw();
    });
    nav.append(
      el(
        "small",
        t(
          "UTC year · differences at selected time",
          "UTC 年度 · 数值为所选时刻的实际时差",
        ),
      ),
    );
    const head = el("div", "", "forecast-base");
    head.append(el("strong", t("Home · ", "当前城市 · ") + name(base)), axis());
    body.replaceChildren(nav, head);
    if (!state.others.length)
      body.append(
        el("p", t("Add another city to compare.", "请添加其他城市进行比较。")),
      );
    const cache = new Map<string, ReturnType<typeof forecast>>();
    for (const id of state.others) {
      const c = clock(id),
        zone = c.zone + "/" + c.fixedOffset;
      if (!cache.has(zone)) cache.set(zone, forecast(base, c, year));
      const f = cache.get(zone),
        details = el("details"),
        summary = el("summary"),
        label = el("strong");
      labels.set(c, label);
      summary.append(el("span", name(c)), label);
      details.append(summary);
      if (f) {
        summary.append(chart(year, f.initial, f.steps));
        details.append(
          el("div", t("Start of Year ", "年初 ") + diff(f.initial)),
        );
        for (const e of f.steps) {
          const line = diff(e.from) + " → " + diff(e.to);
          details.append(el("div", stamp(e.at) + " UTC · " + line));
          if (!events.has(e.at)) events.set(e.at, []);
          events.get(e.at)!.push(name(c) + " " + line);
        }
        if (!f.steps.length)
          details.append(el("small", t("Constant Difference", "全年时差不变")));
      } else details.append(el("small", t("No rule data", "无规则数据")));
      body.append(details);
    }
    for (const [at, lines] of [...events].sort((a, b) => a[0] - b[0])) {
      const row = el("p", stamp(at) + " UTC");
      row.append(el("br"), lines.join(" · "));
      body.append(row);
    }
    body.append(el("small", note()));
    refresh();
  }
  function refresh() {
    const base = clock(state.home);
    cursor(body, year, ms);
    for (const [c, label] of labels) {
      const value = diff(difference(base, c, ms));
      if (label.textContent !== value) label.textContent = value;
    }
  }
  section.ontoggle = () => {
    if (section.open) draw();
  };
  function update(at: number) {
    ms = at;
    if (!manual) year = yearOf(at);
    const id = [zh(), year, state.home, ...state.others].join("/");
    if (key !== id) {
      key = id;
      heading.textContent = t("Time Difference Forecast", "时差变化预测");
      if (section.open) draw();
    } else if (section.open) refresh();
  }
  return { section, update };
}
