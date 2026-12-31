import { decode } from "../domain/zone-geometry";
import { zoneOffsets } from "../domain/zone-offsets";
import {
  canonical,
  effective,
  offsetLabel,
  DAY,
  local,
} from "../domain/engine";
import { nextChange } from "../domain/clock-change";
import type { Site } from "../domain/types";
import type { Viewport } from "../domain/projection";
import { cities } from "../data/cities";
import type { MapPorts } from "./daylight-panel";
import { t, zh } from "./dom";
import { zoneName } from "../data/zone-names-zh";

const degrees = (minutes: number) => ((minutes / 60 + 12) * 11 + 180) % 360;
const color = (minutes: number) =>
  "hsl(" +
  degrees(minutes) +
  " 38% " +
  (60 + 9 * Math.cos((minutes * Math.PI) / 60)) +
  "%)";
export function zoneLayer(
  box: HTMLElement,
  ctx: CanvasRenderingContext2D,
  view: Viewport,
  bytes: Uint8Array,
  ports: MapPorts,
) {
  const { state, clock, name, clockLabel, dateText, scheduler } = ports;
  const { regions, names, hit } = decode(bytes);
  const { offsets, update } = zoneOffsets(names);
  const shapes = regions.map((region) => {
    const path = new Path2D();
    for (const ring of region.rings) {
      for (let i = 0; i < ring.length; i += 2) {
        const x = (ring[i]! + 180) / 360,
          y = (90 - ring[i + 1]!) / 180;
        if (i === 0) path.moveTo(x, y);
        else path.lineTo(x, y);
      }
      path.closePath();
    }
    return { path, zone: region.zone, region };
  });
  let area: string | undefined,
    selected = false,
    last = "",
    lastInfo = "",
    lastLanguage: boolean | undefined;
  let transition:
    | { area: string; from: number; value: ReturnType<typeof nextChange> }
    | undefined;
  function choose(p: Site) {
    const hits = hit(p);
    area = hits.at(-1);
    selected = true;
    scheduler.request();
  }
  const scale = document.createElement("div"),
    details = document.createElement("div"),
    foot = document.createElement("div");
  const select = document.createElement("select");
  select.className = "region-picker";
  select.onchange = () => {
    area = select.value || undefined;
    selected = !!area;
    scheduler.request();
  };
  scale.className = "offset-key";
  details.className = "region-info";
  details.setAttribute("role", "status");
  foot.className = "hint";
  box.replaceChildren(scale, select, details, foot);
  let civil: ReturnType<typeof import("./clock-map").changeMap> | undefined,
    changes = false;
  function mode(on: boolean, module?: typeof import("./clock-map")) {
    if (on && module && !civil) {
      civil = module.changeMap(names, ports, (zone) => {
        area = zone;
        selected = true;
        scheduler.request();
        canvasFocus();
      });
      box.append(civil.tools);
    }
    if (civil) civil.tools.hidden = !on;
    changes = on;
    lastLanguage = undefined;
    lastInfo = "";
    last = "";
    scheduler.request();
  }
  function canvasFocus() {
    ctx.canvas.scrollIntoView({ block: "nearest" });
  }
  function labels() {
    if (lastLanguage === zh()) return;
    lastLanguage = zh();
    const selectedArea = area;
    select.setAttribute("aria-label", t("IANA Region", "IANA 区域"));
    select.replaceChildren(new Option(t("Choose a Region", "选择区域"), ""));
    select.append(...names.map((zone) => new Option(zoneName(zone, zh()), zone)));
    scale.replaceChildren();
    for (const h of [-12, -8, -4, 0, 4, 8, 12, 14]) {
      const item = document.createElement("span");
      item.textContent = (h > 0 ? "+" : "") + h;
      item.style.borderTopColor = color(h * 60);
      scale.append(item);
    }
    scale.prepend("UTC ");
    select.value = selectedArea ?? "";
    scale.classList.toggle("clock-key", changes);
    if (changes) civil?.legend(scale);
    foot.textContent = t(
      "Approximate modern boundaries, including some coastal waters. Local civil rules at the selected time, independent of card DST settings. ",
      "当代近似边界，含部分近海水域。按所选时刻的实际民用时间显示，不受卡片夏令时设置影响。",
    );
    const link = document.createElement("a");
    link.href = "https://opendatacommons.org/licenses/odbl/1-0/";
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent =
      "© OpenStreetMap contributors · Timezone Boundary Builder 2026f · ODbL 1.0";
    const download = document.createElement("a");
    download.href = "./zones.bin?v=" + import.meta.env.VITE_VERSION;
    download.download = "zones.bin";
    download.textContent = t("Data", "数据");
    foot.append(link, " · ", download);
  }
  const representatives = new Map<string, typeof cities>();
  function info(ms: number) {
    const key = [
      area,
      selected,
      ms,
      zh(),
      state.home,
      state.format,
      ...state.others,
    ].join("/");
    if (lastInfo === key) return;
    lastInfo = key;
    select.value = area ?? "";
    details.replaceChildren();
    if (!area) {
      details.textContent = selected
        ? t("No mapped civil zone", "未覆盖民用时区")
        : t("Select land or an IANA region.", "点按陆地或选择 IANA 区域。");
      return;
    }
    if (changes && civil) details.append(civil.info(area));
    else {
      const offset = offsets.get(area);
      if (offset === undefined) {
        details.textContent =
          area + " · " + t("Zone unsupported by browser", "浏览器不支持该时区");
        return;
      }
      const wall = local(ms, { zone: area }, true);
      const delta = offset - effective(ms, clock(state.home), true);
      if (
        !transition ||
        transition.area !== area ||
        ms < transition.from ||
        ms >= (transition.value?.at ?? transition.from + DAY)
      ) {
        transition = {
          area,
          from: ms,
          value: nextChange(ms, { zone: area }, 370),
        };
      }
      const next = transition.value;
      const change = next
        ? new Date(next.at).toISOString().slice(0, 16).replace("T", " ") +
          " UTC → UTC" +
          offsetLabel(next.to)
        : t("None found in 370 days", "370 天内未发现切换");
      details.textContent = [
        dateText(wall, true) + " · " + clockLabel(wall),
        "UTC" +
          offsetLabel(offset) +
          " · " +
          t("vs home ", "相比主城市 ") +
          offsetLabel(delta),
        t("Next Change · ", "下次变更 · ") + change,
      ].join("\n");
    }
    if (!representatives.has(area)) {
      const id = canonical(area);
      representatives.set(
        area,
        cities.filter((c) => c.zone === area || canonical(c.zone) === id),
      );
    }
    for (const c of representatives.get(area)!) {
      const canAdd =
        ports.addCity && ![state.home, ...state.others].includes(c.id);
      const button = document.createElement("button");
      button.className = "atlas-btn";
      button.textContent = (canAdd ? "+ " : "") + name(c);
      button.disabled = !canAdd;
      button.onclick = () => ports.addCity?.(c.id);
      details.append(button);
    }
  }
  // At 1x and 2x a single bounded backing store is cheaper than replaying
  // every polygon during a drag. At higher zoom retain full vector resolution.
  const bitmap = document.createElement("canvas");
  let bitmapKey = "";
  function paint(target: CanvasRenderingContext2D, width: number) {
    target.fillStyle = "#dae5ed";
    target.fillRect(0, 0, 1, 1);
    target.lineWidth = 0.7 / width;
    target.strokeStyle = "#233d5488";
    const { a, d, e, f } = target.getTransform();
    for (const { path, zone, region: r } of shapes) {
      if (
        ((r.east + 180) * a) / 360 + e < 0 ||
        ((r.west + 180) * a) / 360 + e > target.canvas.width ||
        ((90 - r.south) * d) / 180 + f < 0 ||
        ((90 - r.north) * d) / 180 + f > target.canvas.height
      )
        continue;
      const off = offsets.get(zone);
      const style = changes ? civil?.styles.get(zone) : undefined;
      target.fillStyle =
        style?.fill ?? (off === undefined ? "#9ba3ab" : color(off));
      target.strokeStyle = style?.soon ? "#381938" : "#233d5488";
      target.lineWidth = (style?.soon ? 2.2 : 0.7) / width;
      target.fill(path, "evenodd");
      target.stroke(path);
    }
  }
  function render(ms: number, force: boolean) {
    const width = ctx.canvas.width * view.zoom;
    const sourceKey = [
      changes,
      changes && civil ? civil.update(ms) : update(ms),
      width,
    ].join("/");
    const key = [sourceKey, view.revision, area].join("/");
    if (force || last !== key) {
      last = key;
      if (view.zoom <= 2 && bitmapKey !== sourceKey) {
        bitmap.width = width;
        bitmap.height = width / 2;
        const target = bitmap.getContext("2d")!;
        target.scale(width, width / 2);
        paint(target, width);
        bitmapKey = sourceKey;
      }
      view.paint(ctx, () => {
        if (view.zoom <= 2) ctx.drawImage(bitmap, 0, 0, 1, 1);
        else paint(ctx, width);
        if (area) {
          ctx.fillStyle = "#ffe47480";
          ctx.lineWidth = 2.4 / width;
          ctx.strokeStyle = "#102946";
          for (const { path, zone } of shapes)
            if (zone === area) {
              ctx.fill(path, "evenodd");
              ctx.stroke(path);
            }
        }
      });
    }
    labels();
    info(ms);
  }
  labels();
  return {
    mode,
    render,
    choose,
    dispose() {
      bitmap.width = bitmap.height = 0;
    },
  };
}
