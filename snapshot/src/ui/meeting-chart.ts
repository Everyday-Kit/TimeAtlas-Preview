import * as E from "../domain/engine";
import * as G from "../domain/planner";
import * as Q from "../domain/meeting";
import { type Clock, type Wall } from "../domain/types";
import { t, zh, svg } from "./dom";
import type { Ports } from "./ports";
export type RunCache = Map<string, ReturnType<typeof Q.scheduleRuns>>;
export function createMeetingChart(
  {
    state,
    clock,
    home,
    name,
    pad,
    dateText,
    clockLabel,
    localLabel,
  }: Pick<
    Ports,
    | "state"
    | "clock"
    | "home"
    | "name"
    | "pad"
    | "dateText"
    | "clockLabel"
    | "localLabel"
  >,
  addResultText: (
    parent: HTMLElement,
    tag: string,
    content: string,
  ) => HTMLElement,
) {
  const aggregateCache = new Map<
    string,
    ReturnType<typeof Q.availabilityRuns>
  >();
  const M = E.MIN;
  function meetingGraphic(
    parent: HTMLElement,
    s: Q.Score,
    ids: readonly string[],
    cache: RunCache,
    anchor = s.start,
    preferred = false,
  ) {
    const figure = document.createElement("figure");
    figure.className = "atlas-meeting-graphic";
    const region = document.createElement("div");
    region.className = "atlas-meeting-timelines";
    if (preferred) region.classList.add("atlas-meeting-drag-region");
    figure.append(region);
    const labels = {
      work: t("Work", "工作"),
      contact: t("Available", "可联系"),
      rest: t("Rest", "休息"),
      off: t("Day Off", "休息日"),
      meeting: t("Meeting", "会议"),
    };
    const basis = Q.centeredGraphicBounds(
      anchor,
      Math.round((s.end - s.start) / M),
    );
    const start = basis.start,
      end = basis.end,
      L = 1,
      R = 339,
      x = (at: number) => L + ((at - start) / (end - start)) * (R - L);
    const homeStart = E.local(start, home(), state.dst),
      homeEnd = E.local(end, home(), state.dst);
    // Civil-time ticks, resolved through the same DST-aware wall-clock engine.
    const civilTicks = (city: Clock, hours: number[]) => {
      const first = E.local(start, city, state.dst),
        last = E.local(end, city, state.dst);
      const from =
        E.utc({ year: first.year, month: first.month, day: first.day }) - E.DAY;
      const until =
        E.utc({ year: last.year, month: last.month, day: last.day }) + E.DAY;
      const ticks = new Set<number>();
      for (let day = from; day <= until; day += E.DAY) {
        for (const hour of hours) {
          const wall = E.parts(day + hour * 60 * M, "UTC");
          for (const at of E.fromWall(wall, city, state.dst))
            if (at >= start && at <= end) ticks.add(at);
        }
      }
      return [...ticks].sort((a, b) => a - b);
    };
    const ticks = civilTicks(home(), [0, 6, 12, 18]);
    const midnightTicks = (city: Clock) => civilTicks(city, [0]);
    const clockTime = (p: Wall) => pad(p.hour) + ":" + pad(p.minute);
    const localRange = (a: Wall, b: Wall) =>
      clockLabel(a) + " – " + clockLabel(b);
    const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    const weekdays = zh()
      ? ["周日", "周一", "周二", "周三", "周四", "周五", "周六"]
      : ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
    const dateTag = (a: Wall, b: Wall) => {
      const weekday = weekdays[new Date(E.utc(a)).getUTCDay()],
        crossYear = a.year !== b.year,
        crossMonth = crossYear || a.month !== b.month,
        crossDay = G.dateKey(a) !== G.dateKey(b);
      const first = zh()
        ? (crossYear ? a.year + "年" : "") + a.month + "月" + a.day
        : (crossYear ? a.year + " " : "") + months[a.month - 1]! + a.day;
      if (!crossDay) return weekday + " " + first + (zh() ? "日" : "");
      const last = zh()
        ? (crossYear ? b.year + "年" : "") +
          (crossMonth ? b.month + "月" : "") +
          b.day +
          "日"
        : (crossYear ? b.year + " " : "") +
          (crossMonth ? months[b.month - 1]! : "") +
          b.day;
      return weekday + " " + first + " → " + last;
    };
    // Retain the complete axis date range as a tooltip, not an extra visible row.
    figure.title =
      name(home()) +
      " · " +
      dateText(homeStart, true) +
      (G.dateKey(homeStart) !== G.dateKey(homeEnd)
        ? " – " + dateText(homeEnd, true)
        : "") +
      (state.dst ? "" : " · " + t("DST Off", "夏令时关闭"));
    const axis = svg("svg", {
      viewBox: "0 0 340 18",
      class: "atlas-meeting-axis",
      "aria-hidden": "true",
    });
    for (const at of ticks) {
      const part = E.local(at, home(), state.dst);
      const display = clockTime(part);
      const label = svg("text", {
        x: x(at),
        y: 12,
        "text-anchor": x(at) < 16 ? "start" : x(at) > 324 ? "end" : "middle",
        class: "atlas-schedule-label",
      });
      label.textContent = display;
      axis.append(label);
    }
    region.append(axis);
    const rowRuns = ids.map((id) => {
      const k = id + "|" + start + "|" + end;
      let runs = cache.get(k);
      if (!runs) {
        runs = Q.scheduleRuns(
          start,
          end,
          clock(id),
          G.profile(state, id),
          state.dst,
        );
        cache.set(k, runs);
      }
      return runs;
    });
    const aggregate = document.createElement("div");
    aggregate.className = "atlas-meeting-aggregate";
    const aggregateHead = document.createElement("div");
    aggregateHead.className = "atlas-meeting-graph-head";
    addResultText(
      aggregateHead,
      "strong",
      t("Overall Availability", "综合可用时间"),
    );
    addResultText(
      aggregateHead,
      "span",
      t("All " + ids.length + " Cities", "全部 " + ids.length + " 个城市"),
    );
    aggregate.append(aggregateHead);
    const aggregateGraph = svg("svg", {
      viewBox: "0 0 340 34",
      role: "img",
      "aria-label": t(
        "Proportion of cities working, available, resting or on a day off over time",
        "各时间段工作、可联系、休息和休息日的城市比例",
      ),
    });
    const aggregateKey = "aggregate|" + start + "|" + end + "|" + ids.join(",");
    let availability = aggregateCache.get(aggregateKey);
    if (!availability) {
      availability = Q.availabilityRuns(start, end, rowRuns);
      if (aggregateCache.size > 64) aggregateCache.clear();
      aggregateCache.set(aggregateKey, availability);
    }
    for (const run of availability) {
      let y = 5;
      for (const code of ["work", "contact", "rest", "off"] as const) {
        const height = (24 * run[code]) / ids.length;
        if (!height) continue;
        const rect = svg("rect", {
          x: x(run.start),
          y,
          width: x(run.end) - x(run.start),
          height,
          class: "atlas-schedule-" + code,
        });
        const tip = svg("title");
        tip.textContent =
          clockTime(E.local(run.start, home(), state.dst)) +
          " – " +
          clockTime(E.local(run.end, home(), state.dst)) +
          " · " +
          run[code] +
          "/" +
          ids.length +
          " " +
          labels[code];
        rect.append(tip);
        aggregateGraph.append(rect);
        y += height;
      }
    }
    for (const at of ticks)
      aggregateGraph.append(
        svg("line", {
          x1: x(at),
          y1: 5,
          x2: x(at),
          y2: 29,
          class: "atlas-schedule-grid",
        }),
      );
    aggregateGraph.append(
      svg("rect", {
        x: x(s.start),
        y: 2,
        width: x(s.end) - x(s.start),
        height: 30,
        rx: 2,
        class: "atlas-schedule-meeting",
      }),
    );
    aggregate.append(aggregateGraph);
    region.append(aggregate);
    for (const [index, id] of ids.entries()) {
      const city = clock(id),
        row = document.createElement("div");
      row.className = "atlas-meeting-graph-row";
      const head = document.createElement("div");
      head.className = "atlas-meeting-graph-head";
      const local = (at: number) => E.local(at, city, state.dst),
        from = local(s.start),
        to = local(s.end);
      const identity = document.createElement("div"),
        title = document.createElement("strong"),
        range = document.createElement("span");
      identity.className = "atlas-meeting-city-label";
      title.textContent = name(city);
      identity.append(title);
      const details = document.createElement("div"),
        tag = document.createElement("small");
      details.className = "atlas-meeting-local-details";
      tag.className = "atlas-meeting-date-tag";
      tag.textContent = dateTag(from, to);
      range.className = "atlas-meeting-local-range";
      range.textContent = localRange(from, to);
      range.title = localLabel(s.start, id) + " – " + localLabel(s.end, id);
      tag.title = range.title;
      details.append(tag, range);
      head.append(identity, details);
      row.append(head);
      const graph = svg("svg", {
        viewBox: "0 0 340 26",
        role: "img",
        "aria-label": name(city) + ": " + range.title,
      });
      for (const run of rowRuns[index]!) {
        const rect = svg("rect", {
          x: x(run.start),
          y: 5,
          width: x(run.end) - x(run.start),
          height: 16,
          class: "atlas-schedule-" + run.code,
        });
        const tip = svg("title");
        tip.textContent =
          labels[run.code] +
          ": " +
          dateText(local(run.start), true) +
          " " +
          clockTime(local(run.start)) +
          " – " +
          dateText(local(run.end), true) +
          " " +
          clockTime(local(run.end));
        rect.append(tip);
        graph.append(rect);
      }
      for (const at of ticks)
        graph.append(
          svg("line", {
            x1: x(at),
            y1: 5,
            x2: x(at),
            y2: 21,
            class: "atlas-schedule-grid",
          }),
        );
      // Midnight ticks extend outside the bar only; leave its grid and fill intact.
      for (const at of midnightTicks(city)) {
        for (const [y1, y2] of [
          [3, 5],
          [21, 23],
        ] as const)
          graph.append(
            svg("line", {
              x1: x(at),
              y1,
              x2: x(at),
              y2,
              class: "atlas-schedule-midnight",
            }),
          );
      }
      const outline = svg("rect", {
        x: x(s.start),
        y: 2,
        width: x(s.end) - x(s.start),
        height: 22,
        rx: 2,
        class: "atlas-schedule-meeting",
      });
      const tip = svg("title");
      tip.textContent = labels.meeting + ": " + range.title;
      outline.append(tip);
      graph.append(outline);
      row.append(graph);
      region.append(row);
    }
    const legend = document.createElement("div");
    legend.className = "atlas-meeting-legend";
    for (const key of ["work", "contact", "rest", "off", "meeting"] as const) {
      const item = document.createElement("span"),
        swatch = document.createElement("i");
      swatch.className = "atlas-schedule-" + key;
      item.append(swatch, document.createTextNode(labels[key]));
      legend.append(item);
    }
    figure.append(legend);
    const note = document.createElement("figcaption");
    note.textContent = t(
      "Time Axis: " +
        name(home()) +
        " · Overall bar shows proportions of cities in each status. Each city row shows local meeting time.",
      "时间轴：" +
        name(home()) +
        " · 综合条显示各状态的城市比例，各城市行显示当地会议时间。",
    );
    figure.append(note);
    parent.append(figure);
  }

  return { meetingGraphic, clearChart: () => aggregateCache.clear() };
}
