import {
  altitudeSeries,
  phase,
  position,
  type Location,
} from "../domain/astronomy";
import {
  arcs,
  polar,
  seasons,
  nearest,
  type Body,
  type Point,
} from "../domain/paths";
import { local, offset, offsetLabel, MIN } from "../domain/engine";
import { svg, t } from "./dom";
import { drawDisk, diskIcon, riseSetIcon, seasonColors } from "./sky-labels";
import { chartInput } from "./chart-input";
import type { Ports } from "./ports";

export function pathChart(
  box: HTMLElement,
  site: Location,
  day: string,
  initial: number,
  ports: Pick<Ports, "clockLabel" | "lockedShare" | "selectTime">,
  signal: AbortSignal,
) {
  const { start, end } = altitudeSeries(day, site);
  let at = initial,
    lines: Point[][] = [],
    preview = false;
  const bodies: Body[] = ["sun", "moon"];
  const color = { sun: "var(--track-sun)", moon: "var(--track-moon)" };
  const controls = document.createElement("div"),
    plot = svg("svg", {
      viewBox: "0 0 300 300",
      class: "astro-plot polar",
      role: "slider",
      tabindex: 0,
      "aria-label": t("Sky Path Time", "天空轨迹时间"),
      "aria-valuemin": 0,
      "aria-valuemax": Math.ceil((end - start) / MIN) - 1,
    });
  controls.className = "astro-controls";
  function toggle(title: string, on: boolean) {
    const label = document.createElement("label"),
      input = document.createElement("input");
    input.type = "checkbox";
    input.checked = on;
    input.onchange = draw;
    label.append(input, title);
    controls.append(label);
    return input;
  }
  const names = { sun: t("Sun", "太阳"), moon: t("Moon", "月亮") };
  const enabled = {
    sun: toggle(names.sun, true),
    moon: toggle(names.moon, true),
  };
  const compare = toggle(t("Seasons", "节气"), false);
  const background = svg("g"),
    tracks = svg("g"),
    markers = svg("g");
  plot.append(background, tracks, markers);
  for (const r of [42, 84, 126]) {
    background.append(
      svg("circle", {
        cx: 150,
        cy: 150,
        r,
        fill: "none",
        stroke: "currentColor",
        opacity: r === 126 ? 0.45 : 0.18,
      }),
    );
    const text = svg("text", { x: 165, y: 151 - r });
    text.textContent = Math.round(90 - r / 1.4) + "°";
    background.append(text);
  }
  background.append(
    svg("path", {
      d: "M24 150H276M150 24V276",
      opacity: 0.18,
      stroke: "currentColor",
    }),
  );
  for (const [i, name] of [
    t("N", "北"),
    t("E", "东"),
    t("S", "南"),
    t("W", "西"),
  ].entries()) {
    const label = svg("text", {
      x: [150, 288, 150, 12][i],
      y: [14, 154, 295, 154][i],
      "text-anchor": "middle",
      "font-weight": 700,
    });
    label.textContent = name;
    background.append(label);
  }
  const read = document.createElement("div"),
    note = document.createElement("div"),
    legend = document.createElement("div"),
    use = document.createElement("button");
  read.className = "astro-values";
  note.className = "hint";
  legend.className = "hint season-grid";
  use.className = "atlas-btn astro-use";
  use.textContent = t("Use Time", "使用此时间");
  use.hidden = !!ports.lockedShare;
  use.onclick = () => {
    if (!ports.lockedShare) {
      box.closest("dialog")!.close();
      ports.selectTime(at);
    }
  };
  const sun = svg("circle", { r: 6, fill: color.sun, stroke: "var(--paper)" }),
    moon = diskIcon();
  moon.setAttribute("width", "16");
  moon.setAttribute("height", "16");
  moon.removeAttribute("class");
  moon.style.color = color.moon;
  markers.append(sun, moon);
  box.replaceChildren(controls, plot, read, note, legend, use);
  const time = (ms: number) => ports.clockLabel(local(ms, site, true));
  function show(ms: number) {
    at = Math.max(start, Math.min(end - 1, ms));
    const pos = position(at, site);
    const values = [time(at) + " UTC" + offsetLabel(offset(at, site.zone))];
    for (const body of bodies) {
      const h = pos[body],
        point = polar(h.alt, h.az, at),
        node = body === "sun" ? sun : moon;
      node.style.display = point && enabled[body].checked ? "" : "none";
      if (!enabled[body].checked) continue;
      if (point) {
        if (body === "sun") {
          sun.setAttribute("cx", String(point.x));
          sun.setAttribute("cy", String(point.y));
        } else {
          moon.setAttribute("x", String(point.x - 8));
          moon.setAttribute("y", String(point.y - 8));
          drawDisk(moon, phase(at), h.az - pos.limb);
        }
      }
      values.push(
        names[body] +
          "  " +
          h.alt.toFixed(1) +
          "° / " +
          (Math.abs(h.alt) > 89.99 ? "—" : h.az.toFixed(1) + "°") +
          (point ? "" : t(" · Below horizon", " · 地平线下")),
      );
    }
    read.textContent = values.join("\n");
    plot.setAttribute("aria-valuenow", String(Math.floor((at - start) / MIN)));
    plot.setAttribute("aria-valuetext", values.join(", "));
  }
  function draw() {
    tracks.replaceChildren();
    lines = [];
    legend.replaceChildren();
    const events: HTMLElement[] = [];
    const line = (arc: Point[], stroke: string, dash = "") =>
      tracks.append(
        svg("path", {
          d: arc
            .map(
              (p, i) => (i ? "L" : "M") + p.x.toFixed(2) + " " + p.y.toFixed(2),
            )
            .join(""),
          stroke,
          fill: "none",
          "stroke-width": dash ? 1.4 : 2.4,
          "stroke-dasharray": dash || "none",
        }),
      );
    if (compare.checked) {
      const labels = [
        t("Spring", "春分"),
        t("Summer", "夏至"),
        t("Autumn", "秋分"),
        t("Winter", "冬至"),
      ];
      seasons(+day.slice(0, 4), site.zone).forEach((date, i) => {
        const stroke = seasonColors[i]!;
        for (const a of arcs(date, site, "sun")) line(a, stroke, "4 3");
        const item = document.createElement("span");
        item.style.color = stroke;
        item.textContent =
          "● " +
          labels[(i + (site.lat < 0 ? 2 : 0)) % 4] +
          " " +
          date.slice(5) +
          "  ";
        legend.append(item);
      });
    }
    for (const body of bodies) {
      enabled[body].disabled =
        !enabled[body === "sun" ? "moon" : "sun"].checked;
      if (!enabled[body].checked) continue;
      const all = arcs(day, site, body),
        stroke = color[body],
        points = all.flat();
      lines.push(...all);
      if (!points.length) continue;
      const high = points.reduce((a, b) => (a.alt > b.alt ? a : b));
      const labels: HTMLElement[] = [];
      for (const arc of all) {
        line(arc, stroke);
        for (const [p, rise] of [
          [arc[0]!, true],
          [arc.at(-1)!, false],
        ] as const)
          if (p.alt === 0) {
            tracks.append(
              svg("circle", {
                cx: p.x,
                cy: p.y,
                r: 3,
                fill: "var(--paper)",
                stroke,
                "stroke-width": 1.8,
              }),
            );
            const item = document.createElement("span");
            item.className = "rise-set-label";
            const title = body === "sun" ? (rise ? t("Sunrise", "日出") : t("Sunset", "日落")) : (rise ? t("Moonrise", "月升") : t("Moonset", "月落"));
            item.append(riseSetIcon(body === "moon", rise), title + " " + time(p.at));
            labels.push(item);
          }
        const i = Math.floor(arc.length * 0.35),
          p = arc[i]!,
          q = arc[i + 1];
        if (q)
          tracks.append(
            svg("path", {
              d: "M-5 -3L1 0L-5 3",
              stroke,
              fill: "none",
              "stroke-width": 2,
              transform:
                "translate(" +
                p.x +
                " " +
                p.y +
                ") rotate(" +
                (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI +
                ")",
            }),
          );
      }
      tracks.append(
        svg("path", {
          d: "M0 -4L4 0L0 4L-4 0Z",
          fill: stroke,
          transform: "translate(" + high.x + " " + high.y + ")",
        }),
      );
      const row = document.createElement("div");
      row.className = "path-events";
      const peak = document.createElement("span");
      peak.textContent = names[body] + " ◆ " + time(high.at) + " " + high.alt.toFixed(1) + "°";
      row.append(...labels, peak);
      events.push(row);
    }
    note.replaceChildren(t("Altitude / Azimuth · ○ Horizon at 0° · ◆ Highest Point", "高度 / 方位 · ○ 地平线 0° · ◆ 最高点"), ...events);
    show(at);
  }
  chartInput(
    plot,
    signal,
    (e) => {
      const matrix = plot.getScreenCTM();
      if (!matrix) return;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
        matrix.inverse(),
      );
      preview = true;
      show(nearest(lines, p.x, p.y, at));
    },
    (delta) => {
      preview = true;
      show(at + delta * 5 * MIN);
    },
  );
  draw();
  return (ms: number) => {
    if (!preview) show(ms);
  };
}
