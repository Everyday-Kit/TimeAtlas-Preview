import { groupForecast } from "./forecast";
import { calendarText } from "../domain/forecast";
import { download } from "./elements";
import * as C from "../domain/civil";
import { DAY, MIN } from "../domain/engine";
import { el, button } from "./elements";
import { t, zh } from "./dom";
import type { MapPorts } from "./daylight-panel";
import { cities } from "../data/cities";
import {
  status,
  upcoming,
  palette,
  stateLabel,
  eventRow,
  dataNote,
  yearNav,
} from "./clock-labels";
export function changeMap(
  names: string[],
  ports: MapPorts,
  select: (zone: string) => void,
) {
  const { state, clock, name } = ports;
  const forecast = groupForecast(ports);
  const styles = new Map<string, { fill: string; soon: boolean }>();
  const tools = el("div", "", "clock-tools"),
    calendar = el("details"),
    heading = el("summary"),
    body = el("div");
  calendar.append(heading, body);
  tools.append(calendar, forecast.section);
  let revision = 0,
    until = -Infinity,
    since = Infinity,
    year = 0,
    manual = false,
    scope = "all",
    filter = "all",
    key = "",
    selected = 0;
  const regions = [...new Set(C.zoneNames.map((n) => n.split("/")[0]!))].sort();
  function draw() {
    const group = [state.home, ...state.others].map(clock);
    const zones =
      scope === "group"
        ? [
            ...new Set(
              group
                .filter((c) => c.fixedOffset == null)
                .map((c) => C.canonical(c.zone)),
            ),
          ]
        : C.zoneNames.filter(
            (z) => scope === "all" || z.startsWith(scope + "/"),
          );
    const records = zones
      .flatMap((zone) =>
        C.changes({ zone }, ...C.bounds(year))
          .filter(
            (e) =>
              filter === "all" ||
              (filter === "other"
                ? e.kind === "adjustment"
                : filter === "forward"
                  ? e.delta > 0
                  : e.delta < 0),
          )
          .map((e) => ({ zone, e })),
      )
      .sort((a, b) => a.e.at - b.e.at);
    const nav = yearNav(year, (y) => {
      year = y;
      manual = true;
      draw();
    });
    function picker(
      items: string[][],
      value: string,
      run: (v: string) => void,
      label: string,
    ) {
      const input = el("select");
      input.setAttribute("aria-label", label);
      for (const [v, k] of items) input.add(new Option(k!, v));
      input.value = value;
      input.onchange = () => {
        run(input.value);
        draw();
      };
      nav.append(input);
    }
    picker(
      [
        ["all", t("Global", "全球")],
        ["group", t("Current Group", "当前分组")],
        ...regions.map((r) => [r, r]),
      ],
      scope,
      (v) => (scope = v),
      t("Region", "区域"),
    );
    picker(
      [
        ["all", t("All Changes", "全部调整")],
        ["forward", t("Forward", "拨快")],
        ["back", t("Backward", "拨慢")],
        ["other", t("Nonseasonal", "非季节性")],
      ],
      filter,
      (v) => (filter = v),
      t("Direction", "方向"),
    );
    if (records.length)
      nav.append(
        button(t("Export .ics", "导出 .ics"), () =>
          download(
            "TimeAtlas-" + year + ".ics",
            calendarText(records, zh(), Date.now()),
            "text/calendar",
          ),
        ),
      );
    body.replaceChildren(
      nav,
      el(
        "p",
        t(
          "UTC year · local clock before → after",
          "UTC 年度 · 当地钟点变更前 → 后",
        ) +
          " · " +
          records.length,
      ),
    );
    if (!records.length)
      body.append(el("p", t("No clock changes", "没有调钟事件")));
    let index = 0;
    const more = button(t("Show More", "显示更多"), page);
    function page() {
      more.remove();
      const stop = Math.min(index + 24, records.length);
      for (; index < stop; index++) {
        const { zone, e } = records[index]!;
        const related = (scope === "group" ? group : cities)
          .filter((c) => C.canonical(c.zone) === zone)
          .map(name);
        const b = button(
          zone + (related.length ? " · " + related.join(", ") : ""),
          () =>
            select(
              names.find((n) => n === zone) ??
                names.find((n) => C.canonical(n) === zone) ??
                zone,
            ),
        );
        b.className = "clock-event";
        body.append(b, eventRow(e));
      }
      if (index < records.length) body.append(more);
    }
    page();
  }
  calendar.ontoggle = () => {
    if (calendar.open) draw();
  };
  function update(ms: number) {
    selected = ms;
    forecast.update(ms);
    const y = new Date(ms).getUTCFullYear();
    if (!manual) year = Math.min(C.last, Math.max(C.first, y));
    const id = [zh(), year, state.home, ...state.others].join("/");
    if (id !== key) {
      key = id;
      heading.textContent = t("Clock Change Calendar", "时钟变更日历");
      if (calendar.open) draw();
    }

    if (ms < since || ms >= until) {
      since = Math.floor(ms / DAY) * DAY;
      until = since + DAY;
      let changed = false;
      for (const zone of names) {
        const z = { zone },
          r = C.rule(z, ms),
          s = C.stateAt(z, ms),
          next = C.next(z, ms)?.at ?? Infinity;
        const soon = next - ms <= 14 * DAY;
        if (r) {
          const year = new Date(ms + r.offset * MIN).getUTCFullYear();
          since = Math.max(since, Date.UTC(year, 0) - r.offset * MIN);
          until = Math.min(until, Date.UTC(year + 1, 0) - r.offset * MIN);
          for (const e of C.changes(z, since, ms + 1, true))
            since = Math.max(since, e.at);
          if (soon) since = Math.max(since, next - 14 * DAY);
        }
        until = Math.min(until, soon ? next : next - 14 * DAY);
        const old = styles.get(zone);
        if (old?.fill !== palette[s] || old.soon !== soon) {
          styles.set(zone, { fill: palette[s], soon });
          changed = true;
        }
      }
      if (changed) revision++;
    }
    return revision;
  }
  function legend(box: HTMLElement) {
    box.replaceChildren();
    for (const s of Object.keys(palette) as (keyof typeof palette)[]) {
      const item = el("span", stateLabel(s));
      item.style.borderTopColor = palette[s];
      box.append(item);
    }
    box.append(dataNote(t("Outline · next 14 days from selection · ", "描边 · 所选时刻起 14 天内 · ")));
  }
  return {
    styles,
    update,
    tools,
    legend,
    info: (zone: string) => {
      const city = cities.find(
        (c) =>
          c.zone === zone && zone.endsWith("/" + c.en.replaceAll(" ", "_")),
      );
      const box = el("div", "", "clock-region");
      box.append(el("strong", (city ? name(city) + " · " : "") + zone),
        status({ zone }, selected), upcoming({ zone }, selected));
      if (styles.get(zone)?.soon) box.append(el("small", t("Within 14 Days", "14 天内变更")));
      return box;
    },
  };
}
