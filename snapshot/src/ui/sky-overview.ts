import type { Solar, lightTimes } from "../domain/astronomy";
import { MIN } from "../domain/engine";
import { $, t } from "./dom";
import { riseSetIcon } from "./sky-labels";

export function pair(list: HTMLElement, title: string, value: string, event?: { moon: boolean; rise: boolean } | SVGElement) {
  const group = document.createElement("div");
  const term = document.createElement("dt");
  const data = document.createElement("dd");
  term.textContent = title;
  if (event) term.prepend(event instanceof SVGElement ? event : riseSetIcon(event.moon, event.rise));
  data.textContent = value;
  group.append(term, data);
  list.append(group);
  return group;
}

function rows(
  table: HTMLTableElement,
  headings: string[],
  values: [string, string | Node, string | Node][],
) {
  table.replaceChildren();
  const head = table.createTHead().insertRow();
  for (const text of headings) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = text;
    head.append(cell);
  }
  const body = table.createTBody();
  for (const [name, ...times] of values) {
    const row = body.insertRow();
    const label = document.createElement("th");
    label.scope = "row";
    label.textContent = name;
    row.append(label);
    for (const time of times) row.insertCell().append(time);
  }
}

export function renderSun(
  sun: Solar,
  levels: ReturnType<typeof lightTimes>,
  time: (at: number | null) => string,
) {
  const list = $("sky-events"),
    bar = $("sky-day-bar");
  $("sky-polar").textContent =
    sun.state === "crossing"
      ? ""
      : sun.state === "always-above"
        ? t("Polar Day", "极昼")
        : t("Polar Night", "极夜");
  list.replaceChildren();
  pair(list, t("Sunrise", "日出"), time(sun.rise), { moon: false, rise: true });
  pair(list, t("Sunset", "日落"), time(sun.set), { moon: false, rise: false });
  const minutes = Math.round(sun.duration / MIN);
  pair(
    list,
    t("Daylight", "白昼时长"),
    Math.floor(minutes / 60) +
      t(" h ", " 时 ") +
      (minutes % 60) +
      t(" min", " 分"),
  );
  pair(
    list,
    t("Solar Noon", "太阳正午"),
    sun.noon === null ? "—" : time(sun.noon),
  );

  bar.replaceChildren();
  const length = sun.end - sun.start;
  for (const [start, end] of sun.intervals) {
    const span = document.createElement("span");
    span.style.left = (100 * (start - sun.start)) / length + "%";
    span.style.width = (100 * (end - start)) / length + "%";
    bar.append(span);
  }

  const { nautical, astronomical, blue, golden } = levels;
  rows(
    $("sky-twilight"),
    [t("Twilight", "晨昏"), t("Dawn", "晨光始"), t("Dusk", "昏影终")],
    [
      [t("Civil", "民用"), time(sun.dawn), time(sun.dusk)],
      [t("Nautical", "航海"), time(nautical.rise), time(nautical.set)],
      [
        t("Astronomical", "天文"),
        time(astronomical.rise),
        time(astronomical.set),
      ],
    ],
  );
  // Only present complete, chronological intervals within this local date.
  function interval(start: number | null, end: number | null) {
    if (start === null || end === null || start >= end)
      return t("No full interval", "无完整时段");
    const range = document.createDocumentFragment();
    for (const value of [time(start) + "–", time(end)]) {
      const part = document.createElement("span");
      part.textContent = value;
      range.append(part);
    }
    return range;
  }
  rows(
    $("sky-photo"),
    [t("Photography", "摄影时段"), t("Morning", "早晨"), t("Evening", "傍晚")],
    [
      [
        t("Golden Hour", "黄金时刻"),
        interval(blue.rise, golden.rise),
        interval(golden.set, blue.set),
      ],
      [
        t("Blue Hour", "蓝调时刻"),
        interval(sun.dawn, blue.rise),
        interval(blue.set, sun.dusk),
      ],
    ],
  );
}
