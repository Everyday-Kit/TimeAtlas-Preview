import { terrain } from "./sunlight";
import { mapInput } from "./map-input";
import { subsolar, sunElevation, valid } from "../domain/astronomy";
import { local, offsetLabel, effective, MIN } from "../domain/engine";
import type { Site, City } from "../domain/types";
import { setText, t, zh } from "./dom";
import type { MapPorts } from "./daylight-panel";

const coordinate = (v: number, positive: string, negative: string) =>
  Math.abs(v).toFixed(1) + "°" + (v < 0 ? negative : positive);
export function showMap(
  panel: HTMLElement,
  ports: MapPorts,
  close: () => void,
) {
  const { scheduler, state, clock, name, clockLabel, dateText, openSky } =
    ports;
  panel.innerHTML = `
 <header class="day-head"><h2><span class="en">World Map</span><span class="zh">全球地图</span></h2><time></time><button type="button" class="day-close">×</button></header>
 <div class="map-bar"><div class="astro-tabs"><button class="map-day" aria-pressed="true"><span class="en">Daylight</span><span class="zh">昼夜</span></button><button class="map-zones" aria-pressed="false"><span class="en">Time Zones</span><span class="zh">时区</span></button><button class="map-changes" aria-pressed="false"><span class="en">Changes</span><span class="zh">时钟变更</span></button></div><div class="map-tools"><button type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.75"/><path d="M15.5 15.5 21 21 M7.5 10.5h6 M10.5 7.5v6"/></svg></button><button type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.75"/><path d="M15.5 15.5 21 21 M7.5 10.5h6"/></svg></button><button type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4.5 9A8.25 8.25 0 1 1 5.7 17.7M4.5 3.5V9H10"/></svg></button></div></div>
 <div class="day-world">
  <canvas role="img"></canvas>
  <div class="day-sun" aria-hidden="true"></div><div class="day-pins"></div>
 </div>
 <div class="day-key"><span><i></i><span class="en">Night</span><span class="zh">夜晚</span></span><span><i></i><span class="en">Twilight</span><span class="zh">晨昏</span></span><span><i></i><span class="en">Day</span><span class="zh">白昼</span></span><span class="day-sub" role="img"><span class="day-sub-full" aria-hidden="true"></span><span class="day-sub-short" aria-hidden="true"></span><span class="day-sub-coordinates" aria-hidden="true"></span></span></div>
 <div class="day-info"><select></select><span class="day-alt" role="img"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg><span class="day-alt-value" aria-hidden="true"></span></span><button class="atlas-btn day-more" type="button"><span class="en">Sun &amp; Moon</span><span class="zh">日月详情</span> ↗</button><span class="day-local"></span></div>
 <p class="day-empty" hidden></p><div class="zone-data" hidden></div>`;
  const canvas = panel.querySelector("canvas")!,
    pins = panel.querySelector<HTMLElement>(".day-pins")!;
  const marker = panel.querySelector<HTMLElement>(".day-sun")!,
    selector = panel.querySelector("select")!,
    more = panel.querySelector<HTMLButtonElement>(".day-more")!;
  const utc = panel.querySelector("time")!,
    info = panel.querySelector<HTMLElement>(".day-info")!,
    empty = panel.querySelector<HTMLElement>(".day-empty")!;
  const localTime = panel.querySelector<HTMLElement>(".day-local")!,
    altitude = panel.querySelector<HTMLElement>(".day-alt")!,
    altitudeValue = panel.querySelector<HTMLElement>(".day-alt-value")!,
    sub = panel.querySelector<HTMLElement>(".day-sub")!,
    subFull = panel.querySelector<HTMLElement>(".day-sub-full")!,
    subShort = panel.querySelector<HTMLElement>(".day-sub-short")!,
    subCoordinates = panel.querySelector<HTMLElement>(".day-sub-coordinates")!;
  const keyBox = panel.querySelector<HTMLElement>(".day-key")!,
    zoneBox = panel.querySelector<HTMLElement>(".zone-data")!;
  const dayButton = panel.querySelector<HTMLButtonElement>(".map-day")!,
    zoneButton = panel.querySelector<HTMLButtonElement>(".map-zones")!;
  const changeButton = panel.querySelector<HTMLButtonElement>(".map-changes")!;
  let changes = false,
    clockModule: typeof import("./clock-map") | undefined;
  const controller = new AbortController(),
    ctx = canvas.getContext("2d")!,
    raster = document.createElement("canvas");
  let layer: ReturnType<typeof import("./zone-layer").zoneLayer> | undefined,
    zones = false,
    loading = false,
    force = true,
    revision = -1;
  const { view, labels } = mapInput(panel, canvas, scheduler.request, (p) => {
    if (zones) layer?.choose(p);
  });
  const markers = new Map<HTMLElement, Site>();
  function place(el: HTMLElement, p: Site) {
    const at = view.locate(p);
    el.style.left = at.x * 100 + "%";
    el.style.top = at.y * 100 + "%";
    el.hidden = at.x < 0 || at.x > 1 || at.y < 0 || at.y > 1;
  }
  function layerLabel() {
    canvas.setAttribute(
      "aria-label",
      zones
        ? t(
            "Civil time zones. Pan with arrows and press Enter to select the center.",
            "民用时区。方向键平移，回车选择中心区域。",
          )
        : t(
            "World sunlight and twilight by solar altitude",
            "按太阳高度显示全球昼夜和晨昏",
          ),
    );
    labels();
  }
  async function switchLayer(enabled: boolean, civil = false) {
    changes = civil;
    changeButton.setAttribute("aria-pressed", String(civil));
    info.hidden = civil || !selector.options.length;
    if (!civil) layer?.mode(false);
    zones = enabled;
    force = true;
    dayButton.setAttribute("aria-pressed", String(!zones));
    zoneButton.setAttribute("aria-pressed", String(zones && !changes));
    keyBox.hidden = marker.hidden = zones;
    zoneBox.hidden = !zones;
    layerLabel();
    scheduler.request();
    if (!zones || loading) return;
    if (layer && !civil) return;
    loading = true;
    if (!layer) zoneBox.textContent = t("Loading time zones…", "正在加载时区…");
    try {
      if (!layer) {
        const [module, bytes] = await Promise.all([
          import("./zone-layer"),
          fetch("./zones.bin?v=" + import.meta.env.VITE_VERSION, {
            signal: controller.signal,
          }).then((r) => {
            if (!r.ok) throw Error("Geometry");
            return r.arrayBuffer();
          }),
        ]);
        if (controller.signal.aborted) return;
        layer = module.zoneLayer(
          zoneBox,
          ctx,
          view,
          new Uint8Array(bytes),
          ports,
        );
      }
      if (changes) clockModule ??= await import("./clock-map");
      if (!controller.signal.aborted) layer.mode(changes, clockModule);
      scheduler.request();
    } catch {
      layer?.dispose();
      layer = undefined;
      if (!controller.signal.aborted)
        zoneBox.textContent = t(
          "Unavailable · Select Time Zones to retry",
          "暂不可用，点按时区重试",
        );
    } finally {
      loading = false;
    }
  }
  dayButton.onclick = () => switchLayer(false);
  changeButton.onclick = () => switchLayer(true, true);
  zoneButton.onclick = () => switchLayer(true);
  const exit = panel.querySelector<HTMLButtonElement>(".day-close")!;
  exit.onclick = close;
  panel.onkeydown = (e) => {
    if (e.key === "Escape") close();
  };
  let selected: City | undefined,
    ids: string[] = [],
    chinese = false,
    painted = NaN,
    details = "";
  let draw: ReturnType<typeof terrain> | undefined;
  let width = 0,
    measuredWidth = canvas.clientWidth;
  function select(city: City) {
    selected = city;
    selector.value = city.id;
    for (const node of pins.querySelectorAll("button"))
      node.setAttribute("aria-pressed", String(node.dataset.city === city.id));
    scheduler.request();
  }
  more.onclick = () => {
    if (selected) openSky(selected);
  };
  function syncCities() {
    if (
      ids[0] === state.home &&
      chinese === zh() &&
      ids.length === state.others.length + 1 &&
      state.others.every((id, i) => ids[i + 1] === id)
    )
      return;
    ids = [state.home, ...state.others];
    chinese = zh();
    const cities = ids.map(clock).filter((c): c is City => c.type === "city");
    markers.clear();
    pins.replaceChildren();
    selector.replaceChildren();
    selector.setAttribute("aria-label", t("Map City", "地图城市"));
    exit.setAttribute("aria-label", t("Close Map", "关闭地图"));
    layerLabel();
    for (const city of cities) {
      selector.add(new Option(name(city), city.id));
      const node = document.createElement("button");
      node.type = "button";
      node.dataset.city = city.id;
      node.title = name(city);
      node.setAttribute("aria-label", name(city));
      markers.set(node, city);
      place(node, city);
      node.onclick = () => {
        select(city);
        if (zones) layer?.choose(city);
      };
      pins.append(node);
    }
    selector.onchange = () => {
      const c = cities.find((c) => c.id === selector.value);
      if (c) select(c);
    };
    info.hidden = changes || !cities.length;
    empty.hidden = !!cities.length;
    empty.textContent = t(
      "Add a geographic city to show a marker.",
      "添加有地理坐标的城市后即可显示标记。",
    );
    selected = cities.find((c) => c.id === selected?.id) ?? cities[0];
    if (selected) select(selected);
    details = "";
  }
  const resize = new ResizeObserver(([entry]) => {
    if (entry) measuredWidth = entry.contentRect.width;
    scheduler.request();
  });
  resize.observe(canvas);
  const off = scheduler.onFrame((ms) => {
    if (!valid(ms)) return;
    syncCities();
    const size = Math.min(
      1440,
      Math.max(640, Math.round((measuredWidth * devicePixelRatio) / 2) * 2),
    );
    if (width !== size) {
      width = size;
      canvas.width = width;
      canvas.height = width / 2;
      force = true;
      draw = undefined;
      painted = NaN;
    }
    // One minute moves the projected sun by at most one output pixel.
    const minute = Math.floor(ms / MIN) * MIN;
    const key = [minute, selected?.id, state.dst, state.format, zh()].join("/");
    if (revision !== view.revision) {
      revision = view.revision;
      force = true;
      markers.forEach((site, node) => place(node, site));
    }
    if (zones && layer) layer.render(minute, force);
    if (!force && details === key && (zones || painted === minute)) return;
    const stamp = new Date(minute).toISOString();
    setText(utc, stamp.slice(0, 10) + " " + stamp.slice(11, 16) + " UTC");
    if (changes || !window.Astronomy) {
      if (!zones) {
        const unavailable = t("Sunlight unavailable", "日照数据暂不可用");
        subFull.hidden = subShort.hidden = true;
        setText(subCoordinates, unavailable);
        sub.title = unavailable;
        sub.setAttribute("aria-label", unavailable);
      }
      force = false;
      details = key;
      return;
    }
    const sun = subsolar(minute);
    if (!zones) {
      if (painted !== minute) {
        draw ??= terrain(raster, width);
        draw(sun);
        painted = minute;
      }
      view.paint(ctx, () => ctx.drawImage(raster, 0, 0, 1, 1));
      place(marker, sun);
    } else if (!layer && force) ctx.clearRect(0, 0, width, width / 2);
    force = false;
    details = key;

    const coordinates =
      coordinate(sun.lat, "N", "S") + " " + coordinate(sun.lon, "E", "W");
    const fullLabel = t("Subsolar Point", "太阳直射点");
    subFull.hidden = subShort.hidden = false;
    setText(subFull, fullLabel);
    setText(subShort, t("Subsolar", "直射点"));
    setText(subCoordinates, coordinates);
    sub.title = fullLabel + " " + coordinates;
    sub.setAttribute("aria-label", sub.title);
    if (!selected) return;
    const p = local(minute, selected, state.dst);
    const angle = sunElevation(selected, sun);
    setText(
      localTime,
      dateText(p, true) +
        " · " +
        clockLabel(p) +
        " · UTC" +
        offsetLabel(effective(minute, selected, state.dst)),
    );
    const rounded = angle.toFixed(1);
    const signed =
      (Number(rounded) === 0
        ? "0.0"
        : angle > 0
          ? "+" + rounded
          : rounded.replace("-", "−")) + "°";
    setText(altitudeValue, signed);
    altitude.title = t("Sun Altitude", "太阳高度") + " " + signed;
    altitude.setAttribute("aria-label", altitude.title);
  });
  scheduler.request();
  return () => {
    controller.abort();
    layer?.dispose();
    layer = undefined;
    markers.clear();
    raster.width = 0;
    off();
    resize.disconnect();
    panel.onkeydown = null;
    canvas.width = canvas.height = 0;
  };
}
