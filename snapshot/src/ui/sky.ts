import "../styles/atlas/astro-tabs.css";
import skyCSS from "../styles/atlas/altitude-chart.css?url";
import { toolStyle } from "../services/tool-style";
import { cardColor, cardInk } from "../domain/card-color";
import type { SkyDialogPorts } from "./sky-dialog";
import { diskIcon, drawDisk, civilTimeNote, solarTime } from "./sky-labels";
import type { RenderScheduler } from "../services/render-scheduler";
import * as E from "../domain/engine";
import * as G from "../domain/planner";
import { type Clock } from "../domain/types";
import { $, t, zh, svg } from "./dom";
import * as AtlasAstro from "../domain/astronomy";
import * as AtlasSky from "../domain/sky";
export interface CardRef {
  pendingTime?: boolean;
  c: Clock;
  a: HTMLElement;
  phase: HTMLButtonElement | null;
  solar: HTMLElement;
  time: HTMLElement;
  ampm: HTMLElement;
  date: HTMLElement;
  relation: HTMLElement;
  offset: HTMLElement;
  work: HTMLElement;
  changeLabel: HTMLElement;
  meetingEnd: HTMLElement;
  homeOffset: HTMLElement | null;
  visible?: boolean;
  layer?: Element;
  objects?: {
    sun: SVGGElement;
    moon: SVGGElement;
    disk: SVGGElement;
    stars: SVGGElement;
  };
  events?: AtlasAstro.Solar | null;
  eventFormat?: number;
  eventLang?: boolean;
  eventDst?: boolean;
  skyKey?: string | null;
  skyLang?: boolean;
  site?: AtlasAstro.ObserverInput;
}
type SkyPorts = SkyDialogPorts & {
  moving: () => boolean;
  scheduler: RenderScheduler;
  getCards: () => CardRef[];
};
export function mountSky(signal: AbortSignal, ports: SkyPorts) {
  const {
    state,
    name,
    instant,
    scheduler,
    clockLabel,
    update,
    getPoint,
    getCards,
  } = ports;
  let dialog:
    | ReturnType<typeof import("./sky-dialog").mountSkyDialog>
    | undefined;
  const skyDetails = () => dialog?.skyDetails();
  async function openSky(c: Clock) {
    if (!dialog) {
      ports.finishMotion();
      $("sky-title").textContent = name(c);
      $("sky-context").textContent = t("Loading…", "正在加载…");
      ports.openDialog("sky-dialog");
      try {
        const module = (
          await Promise.all([import("./sky-dialog"), toolStyle(skyCSS)])
        )[0];
        if (signal.aborted || !$("sky-dialog").open) return;
        dialog ??= module.mountSkyDialog(signal, { ...ports, point });
      } catch {
        $("sky-context").textContent = t(
          "Close and retry when online.",
          "联网后请关闭并重试。",
        );
        return;
      }
    }
    dialog.openSky(c);
  }
  const cardGrid = $("cards");

  let wasLive = state.live;
  scheduler.subscribe((settled) => {
    cardGrid.classList.toggle(
      "blend-colors",
      settled && !ports.moving() && (!state.live || !wasLive),
    );
    wasLive = state.live;
  });
  const darkSky = matchMedia("(prefers-color-scheme: dark)");
  function point(c: Clock) {
    return getPoint()?.id === c.id && state.home === c.id ? getPoint()! : c;
  }
  const queueSky = scheduler.request;
  const unsubscribe = scheduler.onFrame((ms) => {
    if (!window.Astronomy) return;
    const theme = document.documentElement.dataset.theme;
    const dark = theme ? theme === "dark" : darkSky.matches;
    for (const ref of getCards())
      if (ref.visible !== false) paintSky(ref, ms, dark);
  });
  const observed = new Map<Element, CardRef>();
  const visibleSky =
    window.IntersectionObserver &&
    new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const ref = observed.get(entry.target);
          if (ref) ref.visible = entry.isIntersecting;
        }
        if (getCards().some((r) => r.pendingTime && r.visible)) update();
        else queueSky();
      },
      { rootMargin: "100px" },
    );
  function observeCards() {
    const active = new Set(getCards());
    for (const [node, ref] of observed) {
      if (!active.has(ref)) {
        visibleSky?.unobserve(node);
        observed.delete(node);
      }
    }
    for (const ref of active) {
      if (observed.has(ref.a)) continue;
      observed.set(ref.a, ref);
      ref.visible = !visibleSky;
      visibleSky?.observe(ref.a);
    }
    queueSky();
  }
  function phaseText(phase: AtlasAstro.Phase) {
    return (
      AtlasSky.phaseLabel(phase.angle, zh()) +
      " · " +
      (phase.light * 100).toFixed(1) +
      "%"
    );
  }
  function drawPhase(ref: CardRef, ms: number, site: AtlasAstro.ObserverInput) {
    const phase = AtlasAstro.phase(ms),
      pos = AtlasAstro.hasPoint(site) ? AtlasAstro.position(ms, site) : null;
    const angle = pos ? pos.limb : phase.angle > 180 ? 180 : 0;
    if (ref.phase) {
      drawDisk(ref.phase.querySelector("svg")!, phase, angle);
      const phaseName = AtlasSky.phaseLabel(phase.angle, zh());
      if (ref.phase.lastChild!.textContent !== phaseName)
        ref.phase.lastChild!.textContent = phaseName;
      ref.phase.title = phaseText(phase);
      ref.phase.setAttribute(
        "aria-label",
        name(ref.c) + t(" · Sun & Moon · ", " · 日月详情 · ") + ref.phase.title,
      );
      ref.solar.dataset.phaseReady = "true";
    }
    return { phase, pos };
  }
  function drawObjects(
    ref: CardRef,
    pos: AtlasAstro.Position,
    phase: AtlasAstro.Phase,
  ) {
    const { a } = ref;
    const layer = a.querySelector(".atlas-outline > g[mask]");
    if (!layer) return;
    if (layer !== ref.layer) {
      ref.layer = layer;
      const sun = svg("g", {
        class: "atlas-day-art",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": 1.4,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      });
      sun.style.opacity = "0";
      sun.append(svg("circle", { r: 7 }));
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        sun.append(
          svg("line", {
            x1: Math.cos(a) * 10,
            y1: Math.sin(a) * 10,
            x2: Math.cos(a) * 12,
            y2: Math.sin(a) * 12,
          }),
        );
      }
      const stars = layer.querySelector<SVGGElement>(".atlas-night-art")!;
      // Separate the animated mode offset from the astronomical position.
      // Use ordinary groups instead of transforming a nested SVG viewport
      // (which can be positioned inconsistently in WebKit).
      const solarOffset = svg("g", { class: "atlas-celestial-offset" });
      layer.append(solarOffset);
      solarOffset.append(sun);
      const moon = svg("g", { class: "atlas-sky-moon" });
      const disk = svg("g", { transform: "scale(.75)" });
      const icon = diskIcon();
      disk.append(...icon.childNodes);
      disk.firstElementChild!.setAttribute("stroke", "none");
      moon.append(disk);
      const lunarLayer = svg("g", {
        class: "atlas-lunar-layer atlas-celestial-offset",
      });
      lunarLayer.append(moon);
      layer.append(lunarLayer);
      ref.objects = { sun, moon, disk, stars };
    }
    const { sun, moon, disk, stars } = ref.objects!;
    function place(
      node: SVGElement,
      body: AtlasAstro.Horizontal,
      weight: number,
      kind = "sun",
    ) {
      const v = AtlasSky.project(body, kind);
      node.setAttribute("transform", "translate(" + v.x + " " + v.y + ")");
      node.style.opacity = String(weight * v.opacity);
    }
    place(sun, pos.sun, 0.96);
    place(
      moon,
      pos.moon,
      (0.55 + 0.45 * AtlasSky.smooth(-pos.sun.alt / 8)) *
        AtlasSky.smooth(phase.light / 0.035),
      "moon",
    );
    drawDisk(disk, phase, pos.limb);
    stars.style.opacity = String(
      0.92 * AtlasSky.smooth((-pos.sun.alt - 3) / 9),
    );
  }
  function addSolarRows(slot: HTMLElement, c: Clock) {
    for (const arrow of ["M12 9V2m-3 3 3-3 3 3", "M12 2v7m-3-3 3 3 3-3"]) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "atlas-sky-details";
      row.onclick = () => openSky(c);
      const icon = svg("svg", {
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": 1.8,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        "aria-hidden": "true",
      });
      icon.append(
        svg("path", {
          d:
            arrow +
            " M2 18h20M6 18a6 6 0 0 1 12 0M5 21h14M2 14l1.5.5M22 14l-1.5.5M5 9l1.5 1.5M19 9l-1.5 1.5",
        }),
      );
      row.append(icon, document.createTextNode(""));
      slot.append(row);
    }
  }
  function paintSolar(
    ref: CardRef,
    ms: number,
    site: AtlasAstro.ObserverInput,
    force = false,
  ) {
    if (!force && !state.showSolar) return;
    const { c, solar } = ref;
    if (!AtlasAstro.hasPoint(site) || !AtlasAstro.valid(ms)) {
      if (ref.events) {
        solar.removeAttribute("data-ready");
        ref.events = null;
      }
      return;
    }
    // The returned civil-day interval includes short and long DST days.
    // Keep one result per card; AtlasAstro owns the bounded multi-day cache.
    let e = ref.events;
    if (!e || site !== ref.site || ms < e.start || ms >= e.end) {
      const day = G.dateKey(E.local(ms, c, true));
      if (day < "1900-01-01" || day > "2100-12-31") {
        solar.removeAttribute("data-ready");
        ref.events = null;
        return;
      }
      e = ref.events = AtlasAstro.solar(day, site);
      ref.site = site;
    } else if (
      ref.eventFormat === state.format &&
      ref.eventDst === state.dst &&
      ref.eventLang === zh()
    )
      return;
    ref.eventFormat = state.format;
    ref.eventDst = state.dst;
    ref.eventLang = zh();
    const missing =
      e.state === "always-above"
        ? t("Polar Day", "极昼")
        : e.state === "always-below"
          ? t("Polar Night", "极夜")
          : t("No crossing today", "当日无此事件");
    const note = state.dst ? "" : " · " + civilTimeNote();
    function fill(row: HTMLElement, label: string, at: number | null) {
      const time = at === null ? "—" : solarTime(at, c, clockLabel);
      row.lastChild!.textContent = time;
      row.title = label + " · " + (at === null ? missing : time) + note;
      row.setAttribute(
        "aria-label",
        row.title + t(" · Sun & Moon Details", " · 日月详情"),
      );
    }
    fill(solar.querySelectorAll("button")[0]!, t("Sunrise", "日出"), e.rise);
    fill(solar.querySelectorAll("button")[1]!, t("Sunset", "日落"), e.set);
    solar.dataset.ready = "true";
  }
  function paintSky(
    ref: CardRef,
    ms: number,
    dark: boolean,
    exporting = false,
  ) {
    const { c, a } = ref,
      site = exporting ? c : point(c);
    paintSolar(ref, ms, site, exporting);
    const key = [ms, site.lat, site.lon, dark, state.dst].join("/");
    if (
      key === ref.skyKey &&
      ref.skyLang !== zh() &&
      ref.phase &&
      AtlasAstro.valid(ms)
    )
      drawPhase(ref, ms, site);
    ref.skyLang = zh();
    if (key === ref.skyKey) return;
    ref.skyKey = key;
    if (!AtlasAstro.valid(ms)) {
      delete ref.solar.dataset.phaseReady;
      return;
    }
    const { phase, pos } = drawPhase(ref, ms, site);
    const bg = cardColor(ms, site, dark);
    if (bg) {
      a.style.setProperty("--atlas-card-rgb", bg.join(","));
      a.dataset.colored = "true";
      a.style.color = "rgb(" + cardInk(bg).join(",") + ")";
    }
    if (!pos) return;
    drawObjects(ref, pos, phase);
    const tone = AtlasSky.palette(pos.sun.alt, pos.motion, dark);
    const color = (rgb: number[]) => "rgb(" + rgb.join(",") + ")";
    a.dataset.solar = "true";
    if (!bg) {
      a.style.setProperty("--atlas-card-rgb", tone.bg.join(","));
      a.style.color = color(tone.ink);
    }
    a.style.setProperty("--sky-cloud", String(0.18 + 0.45 * tone.twilight));
  }
  window.addEventListener("atlas-astronomy", queueSky, { signal });
  cardGrid.addEventListener(
    "atlas-art",
    (event) => {
      const ref =
        event.target instanceof Element
          ? observed.get(event.target)
          : undefined;
      if (ref) ref.skyKey = null;
      queueSky();
    },
    { signal },
  );
  darkSky.addEventListener("change", queueSky, { signal });
  const observer = new MutationObserver(queueSky);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  function localizeSky() {
    if (!window.Astronomy) return;
    for (const ref of getCards()) {
      if (!ref.visible) continue;
      const ms = instant(),
        site = point(ref.c);
      paintSolar(ref, ms, site);
      if (ref.phase && AtlasAstro.valid(ms)) drawPhase(ref, ms, site);
      ref.skyLang = zh();
    }
  }
  function paintExport(ref: CardRef, ms: number) {
    if (!window.Astronomy || !AtlasAstro.valid(ms)) return;
    const theme = document.documentElement.dataset.theme;
    paintSky(ref, ms, theme ? theme === "dark" : darkSky.matches, true);
  }
  return {
    paintExport,
    observeCards,
    skyDetails,
    diskIcon,
    openSky,
    addSolarRows,
    localizeSky,
    disposeSky() {
      observer.disconnect();
      visibleSky?.disconnect();
      observed.clear();
      unsubscribe();
      dialog?.disposeDialog();
    },
  };
}
