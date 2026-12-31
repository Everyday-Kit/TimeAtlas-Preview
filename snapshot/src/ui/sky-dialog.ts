import { pair, renderSun } from "./sky-overview";
import { pathChart } from "./path-chart";
import { showDialogStatus } from "./dialogs";
import * as E from "../domain/engine";
import type { Clock } from "../domain/types";
import * as AtlasAstro from "../domain/astronomy";
import { $, svg, t, zh } from "./dom";
import { compactDateText } from "../domain/preferences";
import * as AtlasSky from "../domain/sky";
import * as G from "../domain/planner";
import type { Ports } from "./ports";
import { mountAltitudeChart } from "./altitude-chart";
import { diskIcon, drawDisk, civilTimeNote, solarTime } from "./sky-labels";

type DevicePoint = AtlasAstro.Location & { id: string };
export type SkyDialogPorts = Pick<
  Ports,
  | "state"
  | "instant"
  | "lockedShare"
  | "sharedView"
  | "canon"
  | "clockLabel"
  | "dateText"
  | "finishMotion"
  | "openDialog"
  | "selectTime"
  | "update"
  | "name"
> & {
  renderCards: () => void;
  getPoint: () => DevicePoint | null;
  setPoint: (p: DevicePoint | null) => void;
};
type DialogPorts = SkyDialogPorts & {
  point: (c: Clock) => Clock | DevicePoint;
};
export function mountSkyDialog(
  signal: AbortSignal,
  {
    state,
    instant,
    lockedShare,
    sharedView,
    canon,
    clockLabel,
    dateText,
    finishMotion,
    openDialog,
    selectTime,
    update,
    name,
    renderCards,
    getPoint,
    setPoint,
    point,
  }: DialogPorts,
) {
  const { renderAltitudeChart, resetChart } = mountAltitudeChart(signal, {
    state,
    clockLabel,
    lockedShare,
    selectTime,
  });
  let detailCity: Clock | null = null,
    locationRequest = 0;
  const tabs = document.createElement("div"),
    panel = document.createElement("section");
  tabs.className = "astro-tabs";
  tabs.setAttribute("role", "group");
  panel.id = "astro-panel";
  $("sky-date").before(tabs);
  $("sky-altitude-section").before(panel);
  let preview: number | undefined,
    tab = 0,
    chartKey = "",
    lifetime = new AbortController(),
    refresh: ((at: number) => void) | undefined;
  function clearPanel() {
    lifetime.abort();
    lifetime = new AbortController();
    chartKey = "";
    refresh = undefined;
    $("sky-dialog").classList.remove("annual-view");
    panel.replaceChildren();
    tabs.hidden = panel.hidden = true;
  }
  const buttons = ["altitude", "path", "annual"].map((id, i) => {
    const button = document.createElement("button");
    button.id = "tab-" + id;
    button.onclick = () => {
      tab = i;
      skyDetails();
    };
    tabs.append(button);
    return button;
  });
  function views(c: Clock, site: AtlasAstro.Location, day: string, ms: number) {
    tabs.hidden = false;
    tabs.setAttribute("aria-label", t("Chart", "图表"));
    buttons.forEach((b, i) => {
      b.textContent = [
        t("Altitude", "高度"),
        t("Sky Path", "天空轨迹"),
        t("Annual Daylight", "全年日照"),
      ][i]!;
      b.setAttribute("aria-pressed", String(i === tab));
    });
    const key = [
      tab,
      site.lat,
      site.lon,
      site.zone,
      day,
      zh(),
      state.format,
    ].join("/");
    if (key !== chartKey) {
      clearPanel();
      chartKey = key;
      tabs.hidden = false;
      if (tab !== 0) resetChart();
      $("sky-dialog").classList.toggle("annual-view", tab === 2);
      if (tab === 2) {
        const token = lifetime.signal;
        showDialogStatus(panel);
        import("./annual-chart")
          .then(({ annualChart }) => {
            if (!token.aborted)
              annualChart(
                panel,
                site,
                day,
                name(c),
                { clockLabel, lockedShare, selectTime },
                (at) => {
                  preview = at;
                  tab = 0;
                  skyDetails();
                  $("sky-dialog").querySelector<HTMLElement>(".atlas-dialog-body")!.scrollTop = 0;
                },
                token,
              );
          })
          .catch(() => {
            if (!token.aborted)
              panel.textContent = t(
                "Unavailable. Try again.",
                "暂不可用，请重试。",
              );
          });
      }
      if (tab === 1)
        refresh = pathChart(
          panel,
          site,
          day,
          ms,
          { clockLabel, lockedShare, selectTime },
          lifetime.signal,
        );
    }
    panel.hidden = tab === 0;
    if (tab === 0) renderAltitudeChart(c, site, day, ms);
    else refresh?.(ms);
  }
  function skyDetails() {
    if (!detailCity) return;
    const c = detailCity,
      site = point(c),
      ms = preview ?? instant(),
      summary = $("sky-summary");
    const info = $("sky-context"),
      date = $("sky-date"),
      loc = $("sky-location");
    $("sky-title").textContent = name(c) + t(" · Sun & Moon", " · 日月详情");
    $("sky-sun").hidden = $("sky-moon").hidden = true;
    $("sky-moon-events").replaceChildren();
    summary.replaceChildren();
    loc.hidden = true;
    date.textContent = "";
    $("sky-phase-option").hidden = sharedView;
    $("sky-show-phase").checked = state.showPhase;
    $("sky-solar-option").hidden = sharedView;
    $("sky-show-solar").checked = state.showSolar;
    if (!window.Astronomy) {
      clearPanel();
      resetChart();
      info.textContent = t(
        "Preparing astronomy data. Reconnect if the download was interrupted.",
        "正在准备天文数据。如下载中断，请重新联网。",
      );
      return;
    }
    const A = AtlasAstro;
    const local = E.local(ms, c, true),
      has = AtlasAstro.hasPoint(site);
    const day = G.dateKey(local);
    if (!A.valid(ms) || local.year < 1900 || local.year > 2100) {
      clearPanel();
      resetChart();
      info.textContent = t(
        "Supported dates: 1900–2100.",
        "仅支持 1900 至 2100 年。",
      );
      return;
    }
    date.textContent = dateText(local) + " · " + clockLabel(local);
    const phase = A.phase(ms),
      icon = diskIcon(),
      label = document.createElement("strong");
    drawDisk(
      icon,
      phase,
      has ? A.position(ms, site).limb : phase.angle > 180 ? 180 : 0,
    );
    label.textContent = AtlasSky.phaseLabel(phase.angle, zh());
    const fraction = document.createElement("span");
    fraction.textContent =
      t("", "亮面 ") + (phase.light * 100).toFixed(1) + t("% illuminated", "%");
    $("sky-moon").hidden = false;
    summary.append(icon, label, fraction);
    loc.hidden =
      sharedView ||
      c.type === "zone" ||
      c.type === "fixed" ||
      c.id !== state.home ||
      state.homeMode === "location" ||
      E.canonical(c.zone) !== canon;
    $("sky-locate").textContent =
      getPoint() === site
        ? t("Stop Using Location", "停止使用定位")
        : t("Use My Location", "使用我的位置");
    $("sky-privacy").textContent = t(
      "For this home clock only. Coordinates stay in this tab and are never shared.",
      "仅用于当前主时钟。坐标只保留在此页面，不会随链接分享。",
    );
    const notes = [];
    if (!has) {
      clearPanel();
      resetChart();
    }
    if (!has)
      notes.push(
        t(
          "No location for this clock. Sky colors follow approximate local hours. Choose a city for rise and set times.",
          "此时钟没有坐标，配色按当地钟点估算。请选择具体城市查看日月升落。",
        ),
      );
    else {
      views(c, site, day, ms);
      const e = A.solar(day, site);
      const eventTime = (at: number | null) =>
        at === null
          ? t("No crossing", "当日无此事件")
          : solarTime(at, c, clockLabel);
      $("sky-sun").hidden = false;
      renderSun(e, A.lightTimes(day, site), eventTime);
      const lunar = A.lunar(day, site);
      pair($("sky-moon-events"), t("Moonrise", "月升"), eventTime(lunar.rise), { moon: true, rise: true });
      pair($("sky-moon-events"), t("Moonset", "月落"), eventTime(lunar.set), { moon: true, rise: false });
      notes.push(
        site === getPoint()
          ? t("Using your device location.", "使用设备定位。")
          : t("Using city reference coordinates.", "使用城市参考坐标。"),
      );
      notes.push(
        t(
          "Standard horizon estimates. Terrain, elevation and weather affect visibility.",
          "按标准地平线估算，实际可见性受地形、海拔和天气影响。",
        ),
      );
    }
    if (tab === 0 || !has) {
      // The dialog's selected instant, not today's wall clock, determines
      // the next event. Display its actual civil time for this clock.
      for (const [angle, title] of [
        [0, t("Next New Moon", "下一新月")],
        [180, t("Next Full Moon", "下一满月")],
      ] as const) {
        const at = A.nextMoonPhase(ms, angle);
        let value = "—";
        if (at !== null) {
          const p = E.local(Math.round(at / E.MIN) * E.MIN, c, true);
          value = (p.year === local.year ? compactDateText(p, local.year, zh()) : dateText(p)) + " · " + clockLabel(p);
        }
        const glyph = svg("svg", {
          class: "rise-set-icon",
          viewBox: "0 0 24 24",
          "aria-hidden": "true",
        });
        glyph.append(svg("circle", {
          cx: 12, cy: 12, r: 8,
          fill: angle === 0 ? "var(--ink)" : "var(--paper)",
          stroke: "var(--ink)", "stroke-width": 1.5,
        }));
        const row = pair($("sky-moon-events"), title, value, glyph);
        row.classList.add("moon-phase-event");
        row.dataset.phase = String(angle);
      }
    }
    if (!state.dst && !Number.isInteger(c.fixedOffset))
      notes.unshift(civilTimeNote());
    info.textContent = notes.join(" ");
  }
  function openSky(c: Clock) {
    finishMotion();
    resetChart();
    clearPanel();
    preview = undefined;
    tab = 0;
    detailCity = c;
    $("sky-result").textContent = "";
    skyDetails();
    openDialog("sky-dialog");
  }
  $("sky-dialog").addEventListener(
    "close",
    () => {
      detailCity = null;
      clearPanel();
      resetChart();

      locationRequest++;
      $("sky-locate").disabled = false;
    },
    { signal },
  );
  window.addEventListener("atlas-astronomy", skyDetails, { signal });
  $("sky-locate").onclick = () => {
    const c = detailCity,
      serial = ++locationRequest,
      button = $("sky-locate");
    if (!c || $("sky-location").hidden) return;
    const done = (value: DevicePoint | null) => {
      if (locationRequest !== serial || c !== detailCity) return;
      setPoint(value);
      button.disabled = false;
      $("sky-result").textContent = "";
      AtlasAstro.clear();
      renderCards();
      update();
      skyDetails();
    };
    function unavailable() {
      if (locationRequest !== serial) return;
      button.disabled = false;
      $("sky-result").textContent = t(
        "Location unavailable. The original clock is unchanged.",
        "无法获取定位，保留原时钟设置。",
      );
    }
    if (getPoint() === point(c)) return done(null);
    if (!navigator.geolocation) return unavailable();
    button.disabled = true;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const value = {
          id: c.id,
          lat: coords.latitude,
          lon: coords.longitude,
          zone: c.zone,
        };
        if (AtlasAstro.hasPoint(value)) done(value);
        else unavailable();
      },
      unavailable,
      { maximumAge: 60000, timeout: 12000 },
    );
  };

  return {
    openSky,
    skyDetails,
    disposeDialog() {
      locationRequest++;
      detailCity = null;
      clearPanel();
      resetChart();
    },
  };
}
