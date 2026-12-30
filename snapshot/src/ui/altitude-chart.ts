import { chartInput } from "./chart-input";
import type { Ports } from "./ports";
import * as E from "../domain/engine";
import type { Clock } from "../domain/types";
import * as AtlasAstro from "../domain/astronomy";
import { $, svg, t, zh, setText } from "./dom";
interface View {
  at: number;
  key: string;
  styleKey: string;
  series: AtlasAstro.Series;
  c: Clock;
  site: AtlasAstro.Location;
  selected: number | null;
  cursor: SVGLineElement;
  sun: SVGCircleElement;
  moon: SVGCircleElement;
}
export function mountAltitudeChart(
  signal: AbortSignal,
  {
    state,
    clockLabel,
    lockedShare,
    selectTime,
  }: Pick<Ports, "state" | "clockLabel" | "lockedShare" | "selectTime">,
) {
  const M = E.MIN;
  const altitudeChart = $("sky-altitude-chart"),
    altitudeBox = $("sky-altitude-section");
  const chartLeft = 34,
    chartRight = 330,
    chartTop = 10,
    chartBottom = 140;
  let altitudeView: View | null = null;
  const altitudeY = (angle: number) =>
    chartTop + ((90 - angle) / 180) * (chartBottom - chartTop);
  function chartX(at: number, series: AtlasAstro.Series) {
    return (
      chartLeft +
      ((at - series.start) / (series.end - series.start)) *
        (chartRight - chartLeft)
    );
  }
  function altitudeText(value: number) {
    const v = Math.round(value * 10) / 10;
    return (v > 0 ? "+" : "") + v.toFixed(1) + "°";
  }
  function renderAltitudeChart(
    c: Clock,
    site: AtlasAstro.Location,
    day: string,
    ms: number,
  ) {
    const series = AtlasAstro.altitudeSeries(day, site),
      key = [c.id, site.lat, site.lon, site.zone, day].join("/");
    const styleKey = key + "/" + zh() + "/" + state.format;
    if (!altitudeView || altitudeView.styleKey !== styleKey) {
      const prior = altitudeView?.key === key ? altitudeView.selected : null;
      altitudeChart.replaceChildren();
      const plot = svg("g", { class: "atlas-altitude-plot" });
      plot.append(
        svg("rect", {
          x: chartLeft,
          y: altitudeY(0),
          width: chartRight - chartLeft,
          height: chartBottom - altitudeY(0),
          class: "atlas-altitude-below",
        }),
      );
      const text = (x: number, y: number, value: string, anchor = "middle") => {
        const n = svg("text", { x, y, "text-anchor": anchor });
        n.textContent = value;
        return n;
      };
      for (const h of [90, 45, 0, -45, -90]) {
        const y = altitudeY(h);
        plot.append(
          svg("line", {
            x1: chartLeft,
            x2: chartRight,
            y1: y,
            y2: y,
            class: h === 0 ? "atlas-altitude-horizon" : "atlas-altitude-grid",
          }),
          text(chartLeft - 6, y + 3, h + "°", "end"),
        );
      }
      const ticks = [series.start];
      for (
        let at = series.start + 6 * 3600000;
        at < series.end - 3 * 3600000;
        at += 6 * 3600000
      )
        ticks.push(at);
      ticks.push(series.end);
      for (const at of ticks) {
        const x = chartX(at, series),
          p = E.local(at, c, true),
          endpoint = at === series.end;
        const label =
          endpoint && p.hour === 0 && p.minute === 0 && state.format === 24
            ? "24:00"
            : clockLabel(p);
        plot.append(
          svg("line", {
            x1: x,
            x2: x,
            y1: chartTop,
            y2: chartBottom,
            class: "atlas-altitude-grid",
          }),
          text(
            x,
            157,
            label,
            at === series.start ? "start" : endpoint ? "end" : "middle",
          ),
        );
      }
      for (const body of ["sun", "moon"] as const) {
        const d = series.samples
          .map(
            (sample, i) =>
              (i ? "L" : "M") +
              chartX(sample.at, series).toFixed(2) +
              " " +
              altitudeY(sample[body]).toFixed(2),
          )
          .join(" ");
        plot.append(
          svg("path", {
            d,
            class: "atlas-altitude-line atlas-altitude-" + body,
            fill: "none",
          }),
        );
      }
      const cursor = svg("line", {
        y1: chartTop,
        y2: chartBottom,
        class: "atlas-altitude-cursor",
      });
      const sun = svg("circle", {
          r: 3.5,
          class: "atlas-altitude-dot atlas-altitude-sun",
        }),
        moon = svg("circle", {
          r: 3.5,
          class: "atlas-altitude-dot atlas-altitude-moon",
        });
      altitudeChart.append(plot, cursor, sun, moon);
      altitudeView = {
        at: ms,
        key,
        styleKey,
        series,
        c,
        site,
        selected: prior,
        cursor,
        sun,
        moon,
      };
    }
    const view = altitudeView;
    view.site = site;
    view.c = c;
    const hours = (series.end - series.start) / 3600000;
    setText(
      $("sky-altitude-duration"),
      hours === 24 ? "" : hours + t(" h civil day", "小时民用日"),
    );
    $("sky-altitude-use").hidden = !!lockedShare;
    altitudeChart.setAttribute(
      "aria-label",
      t("Preview daily sun and moon altitude", "预览全天日月高度"),
    );
    altitudeBox.hidden = false;
    showAltitudeAt(view.selected ?? ms, false);
  }
  function showAltitudeAt(at: number, user = true) {
    const v = altitudeView;
    if (!v) return;
    at = Math.max(v.series.start, Math.min(v.series.end - 1, at));
    // The plot is sampled every five minutes; the cursor uses the exact ephemeris.
    at = Math.max(v.series.start, Math.floor(at / M) * M);
    if (user) v.selected = at;
    v.at = at;
    const { sun, moon } = AtlasAstro.position(at, v.site),
      x = chartX(at, v.series);
    v.cursor.setAttribute("x1", String(x));
    v.cursor.setAttribute("x2", String(x));
    for (const [node, body] of [
      [v.sun, sun],
      [v.moon, moon],
    ] as const) {
      node.setAttribute("cx", String(x));
      node.setAttribute("cy", String(altitudeY(body.alt)));
    }
    const local = E.local(at, v.c, true),
      time =
        clockLabel(local) +
        " · UTC" +
        E.offsetLabel(E.effective(at, v.c, true));
    setText($("sky-altitude-time"), time);
    setText($("sky-altitude-sun"), t("Sun ", "太阳 ") + altitudeText(sun.alt));
    setText(
      $("sky-altitude-moon"),
      t("Moon ", "月亮 ") + altitudeText(moon.alt),
    );
    altitudeChart.setAttribute(
      "aria-valuemax",
      String(Math.ceil((v.series.end - v.series.start) / M) - 1),
    );
    altitudeChart.setAttribute(
      "aria-valuenow",
      String(Math.floor((at - v.series.start) / M)),
    );
    altitudeChart.setAttribute(
      "aria-valuetext",
      time +
        " · " +
        $("sky-altitude-sun").textContent +
        " · " +
        $("sky-altitude-moon").textContent,
    );
  }
  function altitudeFromPointer(event: PointerEvent) {
    if (!altitudeView) return;
    const rect = altitudeChart.getBoundingClientRect();
    if (!rect.width) return;
    const x = ((event.clientX - rect.left) * 340) / rect.width;
    const f = Math.max(
      0,
      Math.min(1, (x - chartLeft) / (chartRight - chartLeft)),
    );
    showAltitudeAt(
      altitudeView.series.start +
        f * (altitudeView.series.end - altitudeView.series.start),
    );
  }
  const cancelDrag = chartInput(
    altitudeChart,
    signal,
    altitudeFromPointer,
    (delta) => {
      if (altitudeView) showAltitudeAt(altitudeView.at + delta * 5 * M);
    },
  );
  $("sky-altitude-use").onclick = () => {
    if (!altitudeView || lockedShare) return;
    const at = altitudeView.at;
    $("sky-dialog").close();
    selectTime(at);
  };

  function resetChart() {
    altitudeView = null;
    cancelDrag();
    altitudeBox.hidden = true;
  }
  return { renderAltitudeChart, resetChart };
}
