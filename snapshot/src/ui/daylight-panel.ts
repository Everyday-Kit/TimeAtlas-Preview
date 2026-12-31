import "../styles/atlas/astro-tabs.css";
import daylightCSS from "../styles/map.css?url";
import { toolStyle } from "../services/tool-style";
import { $, t } from "./dom";
import type { Ports } from "./ports";
import type { Clock } from "../domain/types";
import type { RenderScheduler } from "../services/render-scheduler";
import "../styles/daylight.css";

export type MapPorts = Pick<
  Ports,
  "state" | "clock" | "name" | "clockLabel" | "dateText"
> & {
  addCity?: (id: string) => void;
  scheduler: RenderScheduler;
  initAstronomy: () => Promise<void>;
  openSky: (clock: Clock) => void;
};

export function mountDaylight(signal: AbortSignal, ports: MapPorts) {
  const button = $("daylight-toggle"),
    panel = $("daylight");
  let generation = 0,
    dispose: (() => void) | undefined;
  function label() {
    button.title = t("World Maps", "全球地图");
    button.setAttribute("aria-label", button.title);
  }
  label();
  window.addEventListener("dwk-language", label, { signal });
  function close() {
    generation++;
    dispose?.();
    dispose = undefined;
    panel.replaceChildren();
    panel.hidden = true;
    button.setAttribute("aria-expanded", "false");
  }
  async function open() {
    const request = ++generation;
    panel.hidden = false;
    button.setAttribute("aria-expanded", "true");
    panel.textContent = t("Loading world map…", "正在加载全球地图…");
    try {
      if (!window.Astronomy)
        void ports
          .initAstronomy()
          .then(ports.scheduler.request)
          .catch(() => {});
      const map = (
        await Promise.all([import("./daylight"), toolStyle(daylightCSS)])
      )[0];
      if (request !== generation) return;

      dispose = map.showMap(panel, ports, () => {
        close();
        button.focus({ preventScroll: true });
      });
      const bounds = panel.getBoundingClientRect();
      const dock = document
        .querySelector(".atlas-dock")
        ?.getBoundingClientRect();
      const bottom = dock?.height ? dock.top : innerHeight;
      const shift = Math.min(bounds.top - 8, bounds.bottom - bottom + 8);
      if (shift > 0) window.scrollBy({ top: shift, behavior: "instant" });
    } catch {
      if (request !== generation) return;
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "atlas-btn";
      retry.textContent = t("Map unavailable · Retry", "地图暂不可用 · 重试");
      retry.onclick = open;
      panel.replaceChildren(retry);
    }
  }
  button.onclick = () => (panel.hidden ? open() : close());
  signal.addEventListener("abort", close, { once: true });
}
