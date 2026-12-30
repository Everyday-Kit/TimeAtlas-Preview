import { calendar, type Day, type YearData } from "../domain/annual";
import type { Location } from "../domain/astronomy";
import { seasons } from "../domain/paths";
import { local, MIN } from "../domain/engine";
import { yearData } from "../services/annual-data";
import { cities } from "../data/cities";
import { chartInput } from "./chart-input";
import type { Ports } from "./ports";
import { svg, t, zh } from "./dom";

const hour = 60 * MIN;
const colors = ["var(--track-moon)", "#c3664c", "#279779", "#ad69bb"];
function duration(ms: number) {
  const m = Math.round(Math.abs(ms) / MIN);
  return Math.floor(m / 60) + t("h ", "时 ") + (m % 60) + t("m", "分");
}
export function annualChart(
  box: HTMLElement,
  site: Location,
  day: string,
  city: string,
  ports: Pick<Ports, "clockLabel" | "selectTime" | "lockedShare">,
  openDay: (at: number) => void,
  signal: AbortSignal,
) {
  box.innerHTML = `<div class="astro-controls"><select id="annual-year" aria-label="${t("Year", "年份")}"></select>
 <label><input type="checkbox">${t("Civil twilight", "民用晨昏")}</label></div>
 <div class="hint" role="status"></div><div class="annual-plot"></div>
 <div class="hint">${t("Gold · daylight   /   Lines · duration   /   Red · offset change", "金色 · 白昼　曲线 · 时长　红线 · 时差变化")}<br>${t("Hours elapsed since local day began", "纵轴为当地当日起经过的小时数")}</div>
 <div class="astro-values"></div><div class="annual-legend"></div>
 <div class="astro-controls"><select id="compare-city" aria-label="${t("Compare city", "对比城市")}"></select></div>
 <div class="hint annual-extremes"></div><div class="hint annual-seasons"></div>
 <div class="astro-controls"><button class="atlas-btn">${t("Daily details", "当日详情")}</button><button class="atlas-btn">${t("Use time", "使用此时间")}</button></div>`;
  const yearBox = box.querySelector("select")!,
    compare = box.querySelector<HTMLSelectElement>("#compare-city")!,
    twilight = box.querySelector("input")!;
  const status = box.querySelector<HTMLElement>("[role=status]")!,
    values = box.querySelector<HTMLElement>(".astro-values")!,
    legend = box.querySelector<HTMLElement>(".annual-legend")!;
  const [details, use] = Array.from(box.querySelectorAll("button")) as [
    HTMLButtonElement,
    HTMLButtonElement,
  ];
  use.hidden = !!ports.lockedShare;
  const plot = svg("svg", {
    viewBox: "0 0 400 224",
    class: "astro-plot annual",
    tabindex: 0,
    role: "slider",
    "aria-label": t("Day of year", "年内日期"),
    "aria-valuemin": 1,
  });
  const base = svg("g"),
    cursor = svg("line", {
      y1: 10,
      y2: 200,
      stroke: "currentColor",
      "stroke-width": 1.6,
    });
  plot.append(base, cursor);
  box.querySelector(".annual-plot")!.append(plot);
  let year = +day.slice(0, 4),
    dates = calendar(year),
    marks = seasons(year, site.zone),
    index = dates.indexOf(day),
    frame = 0;
  for (let y = 1900; y <= 2100; y++)
    yearBox.add(new Option(String(y), String(y)));
  yearBox.value = String(year);
  type Track = {
    site: Location;
    name: string;
    data: YearData;
    done: boolean;
    error: boolean;
    cancel: () => void;
  };
  const tracks: Track[] = [];
  function options() {
    compare.replaceChildren(new Option(t("+ Compare city", "+ 对比城市"), ""));
    for (const c of cities)
      if (
        !tracks.some(
          (r) =>
            r.site.lat === c.lat &&
            r.site.lon === c.lon &&
            r.site.zone === c.zone,
        )
      )
        compare.add(new Option(zh() ? c.zh : c.en, c.id));
    compare.hidden = tracks.length >= 4;
  }
  function add(site: Location, name: string) {
    const row: Track = {
      site,
      name,
      data: [],
      done: false,
      error: false,
      cancel: () => {},
    };
    tracks.push(row);
    options();
    load(row);
  }
  function load(r: Track) {
    r.cancel();
    r.done = r.error = false;
    r.data = [];
    if (document.hidden) return;
    r.cancel = yearData(r.site, year, (data, done) => {
      if (signal.aborted) return;
      r.done = done;
      if (data instanceof Error) r.error = true;
      else r.data = data;
      request();
    });
  }
  function stop() {
    for (const r of tracks) r.cancel();
    cancelAnimationFrame(frame);
    frame = 0;
  }
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) stop();
      else {
        for (const r of tracks) if (!r.done) load(r);
        request();
      }
    },
    { signal },
  );
  signal.addEventListener("abort", stop, { once: true });
  const x = (i: number) => 27 + ((i + 0.5) * 366) / dates.length;
  const selected = () => tracks[0]?.data[index];
  function instant(d: Day) {
    return d.noon ?? Math.floor((d.start + d.end) / 2);
  }
  function show(n: number) {
    index = Math.max(0, Math.min(dates.length - 1, n));
    const d = selected();
    const time = (at: number | null) =>
      at == null
        ? "—"
        : ports.clockLabel(local(Math.round(at / MIN) * MIN, site, true));
    const lines = [dates[index]!];
    details.disabled = use.disabled = !d;
    if (!d) use.textContent = t("Use time", "使用此时间");
    if (!d) lines.push(d === null ? t("Skipped date", "该日期不存在") : "—");
    else {
      lines.push(
        d.state === "crossing"
          ? t("Rise ", "日出 ") +
              time(d.rise) +
              t(" · Set ", " · 日落 ") +
              time(d.set)
          : d.state === "always-above"
            ? t("Polar day", "极昼")
            : t("Polar night", "极夜"),
      );
      lines.push(
        t("Daylight ", "白昼 ") +
          duration(d.duration) +
          (d.change === null
            ? ""
            : "  (" + (d.change < 0 ? "−" : "+") + duration(d.change) + ")"),
      );
      if (d.jump)
        lines.push(
          t("Offset change · civil day ", "时差变化 · 当日长度 ") +
            duration(d.end - d.start),
        );
      use.textContent = t("Use ", "使用 ") + time(instant(d));
    }
    values.textContent = lines.join("\n");
    cursor.setAttribute("x1", String(x(index)));
    cursor.setAttribute("x2", String(x(index)));
    plot.setAttribute("aria-valuemax", String(dates.length));
    plot.setAttribute("aria-valuenow", String(index + 1));
    plot.setAttribute("aria-valuetext", lines.join(", "));
    tracks.forEach((r, i) => {
      const v = r.data[index];
      const text =
        r.name +
        " (" +
        (r.site.lat > 0
          ? t("N", "北")
          : r.site.lat < 0
            ? t("S", "南")
            : t("Eq", "赤道")) +
        ") · " +
        (v ? duration(v.duration) : "—");
      const el = legend.children[i];
      if (el) el.textContent = text + (i ? " ×" : "");
    });
  }
  function request() {
    if (!frame && !signal.aborted) frame = requestAnimationFrame(draw);
  }
  function draw() {
    if (signal.aborted) return;
    cancelAnimationFrame(frame);
    frame = 0;
    base.replaceChildren();
    const primary = tracks[0]!,
      data = primary.data,
      days = data.filter((d): d is Day => !!d);
    const max = Math.max(
      25,
      ...tracks.flatMap((r) =>
        r.data.map((d) => (d ? (d.end - d.start) / hour : 0)),
      ),
    );
    const y = (ms: number) => 200 - (190 * ms) / hour / max;
    function path(d: string, stroke: string, width = 1, opacity = 1) {
      if (d)
        base.append(
          svg("path", {
            d,
            stroke,
            "stroke-width": width,
            opacity,
            fill: "none",
          }),
        );
    }
    function label(x: number, y: number, s: string) {
      const node = svg("text", { x, y, "text-anchor": "middle" });
      node.textContent = s;
      base.append(node);
    }
    for (let h = 0; h <= max; h += 6) {
      label(12, y(h * hour) + 3, h + "h");
      path("M27 " + y(h * hour) + "h366", "currentColor", 1, 0.15);
    }
    dates.forEach((date, i) => {
      if (date.endsWith("-01"))
        label(x(i) + 12, 216, String(+date.slice(5, 7)));
    });
    function band(key: "intervals" | "twilight", color: string) {
      let d = "";
      data.forEach((day, i) => {
        if (day)
          for (const [a, b] of day[key])
            d += "M" + x(i) + " " + y(a - day.start) + "V" + y(b - day.start);
      });
      path(d, color, 1.15, 0.62);
    }
    if (twilight.checked) band("twilight", "#b9a7de");
    band("intervals", "#edbd5b");
    data.forEach((d, i) => {
      if (d?.jump) path("M" + x(i) + " 10V200", "#c64648", 1.3);
    });

    for (const date of marks) {
      const xx = x(dates.indexOf(date));
      path("M" + xx + " 10V200", "currentColor", 1, 0.32);
      base.append(svg("circle", { cx: xx, cy: 7, r: 3, fill: "currentColor" }));
    }
    box.querySelector(".annual-seasons")!.textContent =
      t("Equinoxes / solstices · ", "二分二至 · ") +
      marks.map((m) => m.slice(5)).join(" · ");
    legend.replaceChildren();
    tracks.forEach((r, j) => {
      let d = "",
        connected = false;
      r.data.forEach((v, i) => {
        if (v)
          d += (connected && !v.jump ? "L" : "M") + x(i) + " " + y(v.duration);
        connected = !!v && !v.jump;
      });
      path(d, colors[j]!, 2);
      const el = document.createElement(j ? "button" : "span");
      el.style.color = colors[j]!;
      if (j) {
        el.className = "atlas-btn";
        el.title = t("Remove comparison", "移除对比");
        el.onclick = () => {
          r.cancel();
          tracks.splice(j, 1);
          options();
          request();
        };
      }
      legend.append(el);
    });
    const complete = tracks.every((r) => r.done);
    status.dataset.complete = String(complete && !tracks.some((r) => r.error));
    status.textContent = tracks.some((r) => r.error)
      ? t("Calculation unavailable", "计算不可用")
      : complete
        ? ""
        : t("Calculating ", "正在计算 ") +
          tracks.reduce((a, b) => a + b.data.length, 0) +
          "/" +
          dates.length * tracks.length;
    const best = (sign: number) =>
      days.reduce((a, b) => (a.duration * sign > b.duration * sign ? a : b));
    const summary = (v: Day) => v.date.slice(5) + " " + duration(v.duration);
    box.querySelector(".annual-extremes")!.textContent =
      primary.done && days.length
        ? t("Longest ", "最长 ") +
          summary(best(1)) +
          t(" · Shortest ", " · 最短 ") +
          summary(best(-1))
        : "";
    show(index);
  }
  yearBox.onchange = () => {
    const suffix = dates[index]!.slice(4);
    year = +yearBox.value;
    dates = calendar(year);
    marks = seasons(year, site.zone);
    index = dates.indexOf(year + suffix);
    if (index < 0) index = 58;
    for (const r of tracks) load(r);
    draw();
  };
  compare.onchange = () => {
    const c = cities.find((c) => c.id === compare.value);
    if (c && tracks.length < 4) {
      add(c, zh() ? c.zh : c.en);
      draw();
    }
  };
  twilight.onchange = request;
  chartInput(
    plot,
    signal,
    (e) => {
      const m = plot.getScreenCTM();
      if (m)
        show(
          Math.floor(
            ((new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
              .x -
              27) *
              dates.length) /
              366,
          ),
        );
    },
    (delta) => show(index + delta),
    30,
  );
  details.onclick = () => {
    const d = selected();
    if (d) openDay(instant(d));
  };
  use.onclick = () => {
    const d = selected();
    if (d && !ports.lockedShare) {
      box.closest("dialog")!.close();
      ports.selectTime(instant(d));
    }
  };
  add(site, city);
  draw();
}
