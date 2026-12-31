import { holidayName } from "./holiday-name";
import { countdown, resolveDay } from "../domain/calendar";
import type { Clock, Wall } from "../domain/types";
import type { createArtwork } from "../data/artwork";
import * as G from "../domain/planner";
import type { CardRef, mountSky } from "./sky";
import type { Ports } from "./ports";
import { CARD_MARKUP, renderLandmark } from "./card-layout";
import { t, zh, setText, svg } from "./dom";

type CardPorts = Pick<
  Ports,
  "state" | "clock" | "lockedShare" | "name" | "openDate"
> &
  Pick<ReturnType<typeof createArtwork>, "sky" | "bundles"> &
  Pick<ReturnType<typeof mountSky>, "addSolarRows" | "openSky" | "diskIcon"> & {
    sorting: () => boolean;
    playing: () => boolean;
    openProfile: (id: string, holidays?: boolean) => void;
  };

export function nonGeo(c: Clock) {
  return c.type === "zone" || c.type === "fixed";
}
function labelTime(button: HTMLElement, city: string) {
  button.title = t(
    "Set Date and Time for " + city,
    "设置" + city + "的日期时间",
  );
  button.setAttribute("aria-description", button.title);
}

export function createCardGrid(
  grid: HTMLElement,
  {
    state,
    clock,
    lockedShare,
    name,
    openDate,
    sky,
    bundles,
    addSolarRows,
    openSky,
    diskIcon,
    sorting,
    openProfile,
    playing,
  }: CardPorts,
) {
  function localizeLandmark(landmark: HTMLElement, c: Clock) {
    renderLandmark(
      landmark,
      zh() ? c.landmarkZh || "当地城市景观" : c.landmark,
    );
  }
  function localizeCards(cardRefs: CardRef[]) {
    for (const ref of cardRefs) {
      const { c, a } = ref,
        isHome = c.id === state.home,
        city = name(c),
        q = (s: string) => a.querySelector<HTMLElement>(s)!;
      const title = q("h2"),
        trigger = title.querySelector(".atlas-city-details-trigger"),
        host = trigger || title;
      const node = Array.from(host.childNodes).find((n) => n.nodeType === 3);
      if (node) node.textContent = city;
      else host.append(document.createTextNode(city));
      if (trigger)
        trigger.setAttribute(
          "aria-label",
          t("City Details: ", "城市详情：") + city,
        );
      if (title.querySelector(".atlas-location-pin"))
        title.title = t("Using Device Location", "使用设备定位");
      if (isHome) {
        const mark = q(".atlas-home span");
        if (mark)
          setText(
            mark,
            nonGeo(c)
              ? t("HOME CLOCK", "当前时钟")
              : t("HOME CITY", "当前城市"),
          );
      }
      localizeLandmark(q(".atlas-landmark"), c);
      labelTime(q(".atlas-time"), city);
      syncOrder(a);
      setText(a.querySelector(".atlas-swipe-delete"), t("Delete", "删除"));
    }
  }

  function syncOrder(card: HTMLElement) {
    const i = state.others.indexOf(card.dataset.cityId!);
    for (const b of card.querySelectorAll<HTMLButtonElement>("[data-edge]")) {
      const last = b.dataset.edge === "last";
      b.disabled = sorting() || i === (last ? state.others.length - 1 : 0);
      b.setAttribute(
        "aria-label",
        last ? t("Move to Bottom", "移到底部") : t("Move to Top", "移到顶部"),
      );
      setText(
        b.querySelector("span"),
        last ? t("Bottom", "移到底部") : t("Top", "移到顶部"),
      );
    }
  }
  function syncControls(card: HTMLElement) {
    const on = sorting();
    const movable = on && card.dataset.cityId !== state.home;
    card.classList.toggle("atlas-movable", movable);
    card.tabIndex = movable ? 0 : -1;
    for (const button of card.querySelectorAll("button")) {
      const disabled =
        on ||
        (!!lockedShare &&
          !button.matches(".atlas-phase-slot,.atlas-sky-details"));
      if (button.disabled !== disabled) button.disabled = disabled;
    }
    syncOrder(card);
  }

  function createCard(c: Clock, isHome: boolean, pinned: boolean): CardRef {
    const id = c.id,
      a = document.createElement("article");
    a.className = "atlas-card";
    a.dataset.cityId = id;
    a.dataset.clockType = c.type || "city";
    a.innerHTML = CARD_MARKUP;
    a.append(sky(c));
    if (c.bundle && bundles.get(c.bundle)?.[id]) a.dataset.art = "ready";
    const q = (s: string) => a.querySelector<HTMLElement>(s)!;
    q("h2").textContent = name(c);
    if (pinned) {
      const pin = svg("svg", {
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "1.9",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        class: "atlas-location-pin",
        "aria-hidden": "true",
      });
      pin.append(
        svg("path", { d: "M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z" }),
        svg("circle", { cx: "12", cy: "10", r: "2.5" }),
      );
      q("h2").prepend(pin);
      q("h2").title = t("Using Device Location", "使用设备定位");
    }
    if (!lockedShare) {
      const title = q("h2"),
        button = document.createElement("button");
      button.type = "button";
      button.className = "atlas-city-details-trigger";
      button.setAttribute(
        "aria-label",
        t("City Details: ", "城市详情：") + name(c),
      );
      button.setAttribute("aria-haspopup", "dialog");
      button.append(...title.childNodes);
      title.append(button);
      button.onclick = (e) => {
        e.stopPropagation();
        if (!sorting()) openProfile(id);
      };
    }
    if (isHome) {
      const mark = q(".atlas-home"),
        house = svg("svg", {
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          "stroke-width": "1.8",
          "stroke-linecap": "round",
          "stroke-linejoin": "round",
          "aria-hidden": "true",
          class: "atlas-home-icon",
        }),
        label = document.createElement("span");
      house.append(
        svg("path", { d: "M3 10.5 12 3l9 7.5M5.5 9v11h13V9M10 20v-6h4v6" }),
      );
      label.textContent = nonGeo(c)
        ? t("HOME CLOCK", "当前时钟")
        : t("HOME CITY", "当前城市");
      mark.append(house, label, q(".atlas-work-status"));
    }
    const homeOffset = isHome ? document.createElement("span") : null;
    if (homeOffset) {
      homeOffset.className = "atlas-home-time-offset";
      homeOffset.hidden = true;
      const amount = document.createElement("span"),
        caption = document.createElement("small");
      amount.className = "atlas-home-offset-amount";
      caption.className = "atlas-home-offset-caption";
      homeOffset.append(amount, caption);
      q(".atlas-clock-line").append(homeOffset);
    }
    localizeLandmark(q(".atlas-landmark"), c);
    const time = q(".atlas-time");
    labelTime(time, name(c));
    time.onclick = () => {
      if (!lockedShare && !sorting()) openDate(c);
    };
    const solar = document.createElement("div");
    solar.className = "atlas-solar";
    solar.classList.toggle("atlas-solar-home", isHome);
    addSolarRows(solar, c);
    q(".atlas-solar-anchor").append(solar);
    const phase = isHome ? document.createElement("button") : null;
    if (phase) {
      phase.type = "button";
      phase.onclick = () => openSky(c);
      phase.setAttribute(
        "aria-label",
        name(c) + t(" · Sun & Moon", " · 日月详情"),
      );
      phase.className = "atlas-phase-slot";
      phase.append(diskIcon(), document.createElement("span"));
      solar.append(phase);
    }
    if (!isHome && !lockedShare) {
      a.classList.add("atlas-swipeable");
      const action = document.createElement("button");
      action.type = "button";
      action.className = "atlas-swipe-delete";
      action.textContent = t("Delete", "删除");
      action.tabIndex = -1;
      action.inert = true;
      const strip = document.createElement("div");
      strip.className = "atlas-order";
      strip.inert = true;
      strip.innerHTML =
        '<button type="button" data-edge="first"><b aria-hidden="true">⤒</b><span></span></button><button type="button" data-edge="last"><b aria-hidden="true">⤓</b><span></span></button>';
      a.append(action, strip);
    }
    const next = document.createElement("button");
    next.className = "atlas-countdown";
    next.hidden = true;
    next.type = "button";
    next.innerHTML =
      '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 20H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v3M7 2v4m9-4v4M3 10h12"/><circle cx="16.5" cy="16.5" r="5.5"/><path d="M16.5 13.5v3l2 1"/></svg><span></span>';
    next.onclick = (e) => {
      e.stopPropagation();
      if (!sorting() && !lockedShare) openProfile(id, true);
    };
    q(".atlas-offset").after(next);
    syncControls(a);
    return {
      c,
      a,
      phase,
      solar,
      time: q(".atlas-time span"),
      ampm: q(".atlas-time small"),
      date: q(".atlas-date-text"),
      relation: q(".atlas-day-relation"),
      offset: q(".atlas-offset"),
      work: q(".atlas-work-status"),
      changeLabel: q(".atlas-clock-change"),
      meetingEnd: q(".atlas-meeting-end"),
      homeOffset,
    };
  }

  function syncProfile({ a, c }: CardRef) {
    const profile = state.profiles[c.id];
    setText(a.querySelector(".atlas-city-note"), profile?.note ?? "");
    setText(
      a.querySelector(".atlas-city-contacts"),
      profile?.contacts.join(" · ") ?? "",
    );
  }

  const previous = new WeakMap<
    CardRef,
    {
      date: string;
      profile: unknown;
      calendar: unknown;
      data: unknown;
      zh: boolean;
    }
  >();
  function syncWork(ref: CardRef, p: Wall) {
    const { work, c, a } = ref;
    const next = a.querySelector<HTMLButtonElement>(".atlas-countdown")!;
    if (work.hidden !== !state.showWork) work.hidden = !state.showWork;
    if (!state.showWork) {
      next.hidden = true;
      previous.delete(ref);
      return;
    }
    const date = G.dateKey(p),
      pr = G.profile(state, c.id),
      day = resolveDay(date, pr);
    let estimated = day.estimated;
    const status = G.status(p, pr, (key) => {
      if (key === date) return day;
      const prior = resolveDay(key, pr);
      estimated ||= prior.estimated;
      return prior;
    });
    if (work.dataset.status !== status) work.dataset.status = status;
    const official = day.forced && !day.manual ? day.label : undefined;
    const label =
      day.forced === "off"
        ? day.custom?.map((x) => x.name).join(" / ") ||
          (official && holidayName(official, zh(), true))
        : "";
    const base =
      label ||
      {
        work: t("Working", "工作中"),
        contact: t("Available", "可联系"),
        rest: t("Rest", "休息"),
        off: t("Day Off", "休息日"),
      }[status];
    const uncertain = c.type === "city" && estimated;
    const loading = uncertain && pr.pending;
    setText(work, base + (loading ? " …" : ""));
    work.toggleAttribute(
      "data-incomplete",
      uncertain && !loading && !day.known,
    );
    let title = official
      ? (day.forced === "work" ? base + " · " : "") +
        holidayName(official, zh())
      : base;
    if (loading) title += t(" · Loading holidays…", " · 正在加载节假日…");
    else if (uncertain)
      title +=
        day.basis === "fallback"
          ? t(
              " · Estimated from your weekly schedule. Holiday coverage is incomplete.",
              " · 假日数据不完整，按每周排班估算。",
            )
          : t(
              " · Estimated. See Holidays for date details.",
              " · 预计状态，日期依据见节假日。",
            );
    if (work.title !== title) {
      work.title = title;
      work.setAttribute("role", "note");
      work.setAttribute("aria-label", title);
    }
    if (state.minimalCards || playing() || lockedShare || c.type !== "city")
      return;
    const prior = previous.get(ref);
    if (
      prior?.date === date &&
      prior.profile === state.profiles[c.id] &&
      prior.calendar === pr.calendar &&
      prior.data === pr.data &&
      prior.zh === zh()
    )
      return;
    previous.set(ref, {
      date,
      profile: state.profiles[c.id],
      calendar: pr.calendar,
      data: pr.data,
      zh: zh(),
    });
    const result = countdown(date, pr);
    next.hidden = !result;
    if (result) {
      const { days, work } = result;
      const text = t(
        (work ? "Work" : "Off") +
          (days === 1 ? " tomorrow" : " in " + days + "d"),
        (days === 1 ? "明天" : days + "天后") + (work ? "上班" : "休息"),
      );
      const display = (result.estimated ? "≈ " : "") + text;
      setText(next.lastElementChild, display);
      next.setAttribute(
        "aria-label",
        name(c) +
          " · " +
          (result.estimated ? t("Estimated · ", "预计 · ") : "") +
          text +
          t(" · Holidays", " · 节假日"),
      );
    }
  }

  // A group's order and notes can change without changing the clock or its sky.
  // Recreate only cards whose structure/handlers must change (home role or pin).
  function reconcile(previous: CardRef[], usePin: boolean) {
    const existing = new Map(previous.map((ref) => [ref.c.id, ref]));
    const next = [state.home, ...state.others].map((id) => {
      const home = id === state.home;
      const pinned = home && usePin;
      let ref = existing.get(id);
      if (
        ref &&
        !!ref.homeOffset === home &&
        (!home || !!ref.a.querySelector(".atlas-location-pin") === pinned)
      ) {
        existing.delete(id);
      } else {
        ref = createCard(clock(id), home, pinned);
      }
      syncOrder(ref.a);
      syncProfile(ref);
      return ref;
    });
    for (const ref of existing.values()) ref.a.remove();
    // Drag and keyboard sorting can change DOM order independently of the old array.
    let cursor = grid.firstElementChild;
    const tail = document.createDocumentFragment();
    for (const { a } of next) {
      if (!cursor) tail.append(a);
      else if (cursor === a) cursor = cursor.nextElementSibling;
      else grid.insertBefore(a, cursor);
    }
    if (tail.childElementCount) grid.append(tail);
    return next;
  }
  return { reconcile, localizeCards, syncProfile, syncWork, syncControls };
}
