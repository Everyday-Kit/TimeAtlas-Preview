import * as E from "../domain/engine";
import * as Q from "../domain/meeting";
import * as Z from "../data/zones";
import { type Clock, type Config, type Site } from "../domain/types";
import { $, t, targetOf } from "./dom";
import type { Ports, Commands } from "./ports";
type DevicePoint = Site & { id: string; zone: string };
export type ClockDraft = {
  id: string;
  mode: Config["homeMode"] | null;
  point: DevicePoint | null;
};
type Replacement = {
  calculator?: (c: Clock) => string;
  original: string;
  draft: ClockDraft;
  accept: (draft: ClockDraft) => void;
};
export function mountPicker(
  signal: AbortSignal,
  {
    canon,
    lockedShare,
    state,
    instant,
    clock,
    home,
    cities,
    byId,
    key,
    homeDefault,
    browserZone,
    fallback,
    detected,
    browserHomeId,
    sharedView,
    openDialog,
    name,
    finishMotion,
    renderCards,
    update,
    actions,
  }: Pick<
    Ports,
    | "canon"
    | "lockedShare"
    | "state"
    | "instant"
    | "clock"
    | "home"
    | "cities"
    | "byId"
    | "key"
    | "homeDefault"
    | "browserZone"
    | "fallback"
    | "detected"
    | "browserHomeId"
    | "sharedView"
    | "openDialog"
    | "name"
    | "finishMotion"
    | "update"
  > &
    Commands<"setCities" | "setHome"> & { renderCards: () => void },
) {
  let locationPoint: DevicePoint | null = null;
  const recentCityKey = key + "-recent-cities";
  let recentCityIds: string[] = [];
  try {
    recentCityIds = Q.recentCities(
      JSON.parse(localStorage.getItem(recentCityKey) || "[]"),
      [],
      (id) => byId.has(id),
    );
  } catch {}
  const popularCityIds = [
    "new-york",
    "london",
    "tokyo",
    "shanghai",
    "hong-kong",
    "singapore",
    "paris",
    "dubai",
    "los-angeles",
    "sydney",
  ];
  function rememberCities(ids: readonly string[]) {
    if (sharedView || !ids.length) return;
    recentCityIds = Q.recentCities(recentCityIds, [...ids].reverse(), (id) =>
      byId.has(id),
    );
    try {
      localStorage.setItem(recentCityKey, JSON.stringify(recentCityIds));
    } catch {}
  }
  let replacement: Replacement | undefined;
  let cityMode = "add",
    cityCategory = "cities",
    draftCities: string[] = [],
    homeDraftMode: Config["homeMode"] = "browser",
    homeDraftId: string | null = null,
    homeDraftPoint: DevicePoint | null = null,
    homeRequest = 0;
  function distanceKm(a: Site, b: Site) {
    const rad = Math.PI / 180,
      h =
        Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
        Math.cos(a.lat * rad) *
          Math.cos(b.lat * rad) *
          Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(Math.max(0, Math.min(1, h))));
  }
  function nearbyHomeCities(lat: number, lon: number) {
    return cities
      .filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lon))
      .map((c) => ({ c, km: distanceKm({ lat, lon }, c) }))
      .sort((a, b) => a.km - b.km)
      .slice(0, 5);
  }
  const locationAnchorKey = () => key + "-location-anchor-" + state.activeGroup;
  function readLocationAnchor() {
    try {
      const a = JSON.parse(localStorage.getItem(locationAnchorKey()) || "null");
      return a?.id === state.home &&
        Number.isFinite(a.lat) &&
        Number.isFinite(a.lon) &&
        Math.abs(a.lat) <= 90 &&
        Math.abs(a.lon) <= 180
        ? a
        : null;
    } catch {
      return null;
    }
  }
  function saveLocationAnchor(p: Site | null) {
    if (sharedView) return;
    try {
      if (p)
        localStorage.setItem(
          locationAnchorKey(),
          JSON.stringify({
            id: state.home,
            lat: +p.lat.toFixed(3),
            lon: +p.lon.toFixed(3),
          }),
        );
      else localStorage.removeItem(locationAnchorKey());
    } catch {}
  }
  let autoLocationSerial = 0,
    pendingLocationReview: {
      id: string;
      group: string;
      km: number;
      point: DevicePoint;
    } | null = null;
  function showLocationReview() {
    const review = pendingLocationReview;
    if (!review) return;
    if (
      state.homeMode !== "location" ||
      state.home !== review.id ||
      state.activeGroup !== review.group
    ) {
      pendingLocationReview = null;
      return;
    }
    if (document.querySelector("dialog[open]")) return;
    $("location-review-message").textContent = t(
      "Your location has changed. You are about " +
        Math.round(review.km) +
        " km from " +
        name(home()) +
        ". Choose a nearby city or keep your current city.",
      "你的位置已发生变化，距离" +
        name(home()) +
        "约 " +
        Math.round(review.km) +
        " 公里。请选择附近城市，或保留当前城市。",
    );
    openDialog("location-review-dialog");
  }
  function refreshHomeLocation() {
    const serial = ++autoLocationSerial,
      group = state.activeGroup,
      id = state.home;
    pendingLocationReview = null;
    if (sharedView || state.homeMode !== "location" || !navigator.geolocation)
      return;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (
          serial !== autoLocationSerial ||
          state.activeGroup !== group ||
          state.home !== id ||
          state.homeMode !== "location"
        )
          return;
        const lat = coords.latitude,
          lon = coords.longitude;
        if (
          !Number.isFinite(lat) ||
          !Number.isFinite(lon) ||
          Math.abs(lat) > 90 ||
          Math.abs(lon) > 180
        )
          return;
        const localPoint = { id, lat, lon, zone: home().zone };
        const c = home();
        if (c.type !== "city") return;
        locationPoint = localPoint;
        const anchor = readLocationAnchor();
        const km = distanceKm(localPoint, c),
          nearby = nearbyHomeCities(lat, lon),
          outside = !nearby.some((x) => x.c.id === id);
        if (
          Number.isFinite(km) &&
          km > 100 &&
          (anchor
            ? distanceKm(anchor, localPoint) > 50 &&
              (outside || km - distanceKm(anchor, c) > 50)
            : outside)
        ) {
          pendingLocationReview = { id, group, km, point: localPoint };
          showLocationReview();
        } else if (!anchor) saveLocationAnchor(localPoint);
        renderCards();
        update();
      },
      () => {},
      { maximumAge: 0, timeout: 12000 },
    );
  }
  $("location-keep").onclick = () => {
    if (pendingLocationReview) saveLocationAnchor(pendingLocationReview.point);
    pendingLocationReview = null;
    $("location-review-dialog").close();
  };
  $("location-reselect").onclick = () => {
    const review = pendingLocationReview;
    pendingLocationReview = null;
    $("location-review-dialog").close();
    if (!review) return;
    openCity("home");
    homeDraftMode = "location";
    homeDraftPoint = review.point;
    homeDraftId = nearbyHomeCities(review.point.lat, review.point.lon).some(
      (x) => x.c.id === state.home,
    )
      ? state.home
      : null;
    syncHomePicker();
  };
  $("location-review-dialog").addEventListener(
    "cancel",
    (e) => {
      e.preventDefault();
      $("location-keep").click();
    },
    { signal },
  );
  for (const dialog of document.querySelectorAll("dialog"))
    dialog.addEventListener(
      "close",
      () => {
        if (pendingLocationReview) queueMicrotask(showLocationReview);
      },
      { signal },
    );
  function syncHomePicker() {
    const isHome = cityMode === "home",
      manual = !isHome || homeDraftMode === "manual";
    $("home-source").hidden = !isHome;
    $("home-browser").hidden = !isHome || homeDraftMode !== "browser";
    $("home-location").hidden = !isHome || homeDraftMode !== "location";
    $("city-manual").hidden = !manual;
    for (const b of $("home-source").querySelectorAll<HTMLButtonElement>(
      "button",
    ))
      b.setAttribute(
        "aria-pressed",
        String(b.dataset.source === homeDraftMode),
      );
    const c = clock(homeDefault);
    $("home-browser-zone").textContent =
      browserZone +
      " · UTC" +
      E.offsetLabel(E.effective(instant(), c, state.dst));
    $("home-browser-city").textContent = name(
      clock(browserHomeId(homeDraftId)),
    );
    const browserList = $("home-browser-cities");
    browserList.replaceChildren();
    const matches = cities.filter((city) => E.canonical(city.zone) === canon);
    for (const city of matches.length ? matches : [c]) {
      const b = document.createElement("button"),
        label = document.createElement("span"),
        info = document.createElement("small"),
        check = document.createElement("span");
      b.type = "button";
      b.className = "atlas-btn city-option";
      b.setAttribute("aria-pressed", String(city.id === homeDraftId));
      b.classList.toggle("city-selected", city.id === homeDraftId);
      label.textContent = name(city);
      info.textContent =
        "UTC" + E.offsetLabel(E.effective(instant(), city, state.dst));
      check.className = "atlas-city-check";
      check.textContent = "✓";
      check.hidden = city.id !== homeDraftId;
      check.setAttribute("aria-hidden", "true");
      b.append(label, info, check);
      b.onclick = () => {
        homeDraftId = city.id;
        syncHomePicker();
      };
      browserList.append(b);
    }
    $("home-location-result").textContent = homeDraftPoint
      ? t("Latitude: ", "纬度：") +
        homeDraftPoint.lat.toFixed(5) +
        " · " +
        t("Longitude: ", "经度：") +
        homeDraftPoint.lon.toFixed(5)
      : "";
    const list = $("home-nearby");
    list.replaceChildren();
    list.hidden = !homeDraftPoint;
    $("home-nearby-title").hidden = !homeDraftPoint;
    if (homeDraftPoint)
      for (const { c, km } of nearbyHomeCities(
        homeDraftPoint.lat,
        homeDraftPoint.lon,
      )) {
        const b = document.createElement("button"),
          label = document.createElement("span"),
          info = document.createElement("small"),
          check = document.createElement("span");
        b.type = "button";
        b.className = "atlas-btn city-option";
        b.setAttribute("aria-pressed", String(c.id === homeDraftId));
        b.classList.toggle("city-selected", c.id === homeDraftId);
        label.textContent = name(c);
        info.textContent =
          (km < 10 ? km.toFixed(1) : Math.round(km)) +
          " km · UTC" +
          E.offsetLabel(E.effective(instant(), c, state.dst));
        check.className = "atlas-city-check";
        check.textContent = "✓";
        check.hidden = c.id !== homeDraftId;
        check.setAttribute("aria-hidden", "true");
        b.append(label, info, check);
        b.onclick = () => {
          if (!homeDraftPoint) return;
          homeDraftId = c.id;
          homeDraftPoint = { ...homeDraftPoint, id: c.id, zone: c.zone };
          syncHomePicker();
        };
        list.append(b);
      }
    $("city-save").disabled =
      isHome &&
      homeDraftMode === "location" &&
      (!homeDraftPoint || !homeDraftId);
  }
  $("home-source").onclick = (e) => {
    const b = targetOf(e).closest<HTMLElement>("button[data-source]");
    if (!b) return;
    homeRequest++;
    $("home-locate").disabled = false;
    const mode = b.dataset.source;
    const current = replacement?.draft.id ?? state.home;
    if (mode !== "manual" && mode !== "browser" && mode !== "location") return;
    homeDraftMode = mode;
    homeDraftId =
      homeDraftMode === "browser"
        ? browserHomeId(current)
        : homeDraftMode === "manual"
          ? current
          : null;
    homeDraftPoint = null;
    syncHomePicker();
    if (homeDraftMode === "manual") renderCities();
  };
  $("home-locate").onclick = () => {
    const serial = ++homeRequest,
      b = $("home-locate");
    const fail = () => {
      if (serial !== homeRequest) return;
      b.disabled = false;
      $("home-location-result").textContent = t(
        "Location unavailable. Your home clock is unchanged.",
        "无法获取定位，当前时钟保持不变。",
      );
    };
    if (!navigator.geolocation) return fail();
    b.disabled = true;
    homeDraftId = null;
    homeDraftPoint = null;
    syncHomePicker();
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (
          serial !== homeRequest ||
          !$("city-dialog").open ||
          homeDraftMode !== "location"
        )
          return;
        const lat = coords.latitude,
          lon = coords.longitude;
        if (
          !Number.isFinite(lat) ||
          !Number.isFinite(lon) ||
          Math.abs(lat) > 90 ||
          Math.abs(lon) > 180
        )
          return fail();
        if (!nearbyHomeCities(lat, lon).length) return fail();
        homeDraftId = null;
        homeDraftPoint = { lat, lon, id: "", zone: "" };
        b.disabled = false;
        syncHomePicker();
      },
      fail,
      { maximumAge: 60000, timeout: 12000 },
    );
  };
  function syncCityCategory() {
    for (const b of $("city-category").querySelectorAll<HTMLButtonElement>(
      "button",
    ))
      b.setAttribute(
        "aria-pressed",
        String(b.dataset.category === cityCategory),
      );
  }
  function title() {
    return cityMode === "home"
      ? t("Choose Home Clock", "选择当前时钟")
      : cityMode === "replace"
        ? t("Change Clock", "修改时钟")
        : t("Add Clocks", "添加时钟");
  }
  function openCity(mode: "home" | "add" | "replace", change?: Replacement) {
    if (lockedShare) return;
    if (!change?.calculator) finishMotion();
    replacement = change;
    cityMode = mode;
    draftCities = [...state.others];
    const current = change?.draft.id ?? state.home;
    const type = mode === "add" ? "city" : clock(current).type;
    cityCategory =
      type === "zone" ? "zones" : type === "fixed" ? "utc" : "cities";
    syncCityCategory();
    $("city-title").textContent = title();
    homeRequest++;
    $("home-locate").disabled = false;
    homeDraftMode = change ? (change.draft.mode ?? "manual") : state.homeMode;
    homeDraftId =
      homeDraftMode === "browser" ? browserHomeId(current) : current;
    homeDraftPoint = change
      ? change.draft.point
      : homeDraftMode === "location" && locationPoint?.id === current
        ? locationPoint
        : null;
    $("city-save").hidden = false;
    syncHomePicker();
    $("city-search").value = "";
    $("city-results").scrollTop = 0;
    renderCities();
    openDialog("city-dialog");
  }
  function renderCities() {
    const query = $("city-search").value.trim().toLowerCase(),
      list = $("city-results"),
      ms = instant(),
      scroll = list.scrollTop;
    list.replaceChildren();
    const cityList =
      cityMode === "home" && !detected ? [fallback, ...cities] : cities;
    const available =
        cityCategory === "zones"
          ? Z.regional
          : cityCategory === "utc"
            ? Z.fixed
            : cityList,
      byAvailable = new Map(available.map((c) => [c.id, c]));
    const sections: { label: string; items: Clock[] }[] = [],
      used = new Set<string>();
    function section(label: string, items: (Clock | undefined)[]) {
      const unique = items.filter((c): c is Clock => !!c && !used.has(c.id));
      for (const c of unique) used.add(c.id);
      if (unique.length) sections.push({ label, items: unique });
    }
    if (query)
      section(
        t("Search Results", "搜索结果"),
        available.filter((c) => Z.matches(c, query)),
      );
    else {
      section(
        t("Recently Used", "最近使用"),
        recentCityIds.map((id) => byAvailable.get(id)),
      );
      if (cityCategory === "cities")
        section(
          t("Popular Cities", "常用城市"),
          popularCityIds.map((id) => byAvailable.get(id)),
        );
      section(
        cityCategory === "zones"
          ? t("Regional Time Zones", "地区时区")
          : cityCategory === "utc"
            ? t("Fixed Offsets (No DST)", "固定偏移（无夏令时）")
            : t("All Cities", "全部城市"),
        available,
      );
    }
    for (const { label: heading, items } of sections) {
      const h = document.createElement("h3");
      h.className = "atlas-city-section-title";
      h.textContent = heading;
      list.append(h);
      for (const c of items) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "atlas-btn city-option";
        const label = document.createElement("span"),
          info = document.createElement("small"),
          check = document.createElement("span");
        label.textContent =
          name(c) + (c.type === "zone" ? " (" + c.alias + ")" : "");
        const abbr = Z.abbreviation(c, ms, state.dst);
        info.textContent =
          c.type === "fixed"
            ? t("Fixed", "固定")
            : (abbr ? abbr + " · " : "") +
              "UTC" +
              E.offsetLabel(E.effective(ms, c, state.dst));
        if (c.type === "zone") label.title = c.zone;
        check.className = "atlas-city-check";
        check.textContent = "✓";
        check.setAttribute("aria-hidden", "true");
        if (replacement?.calculator)
          info.textContent = replacement.calculator(c);
        const fixed =
          !replacement?.calculator &&
          cityMode !== "home" &&
          c.id === state.home;
        const selected =
          cityMode === "add"
            ? fixed || draftCities.includes(c.id)
            : c.id === homeDraftId;
        b.classList.toggle("city-selected", selected);
        b.disabled =
          fixed ||
          (!replacement?.calculator &&
            cityMode === "replace" &&
            c.id !== replacement?.original &&
            state.others.includes(c.id));
        b.setAttribute("aria-pressed", String(selected));
        check.hidden = !selected;
        b.append(label, info, check);
        if (fixed) info.textContent += t(" · Home", " · 当前城市");
        b.onclick = () => {
          if (cityMode !== "add") {
            homeDraftId = c.id;
            renderCities();
            return;
          }
          if (c.id === state.home) return;
          const i = draftCities.indexOf(c.id);
          if (i >= 0) draftCities.splice(i, 1);
          else draftCities.push(c.id);
          const checked = draftCities.includes(c.id);
          b.classList.toggle("city-selected", checked);
          b.setAttribute("aria-pressed", String(checked));
          check.hidden = !checked;
        };
        list.append(b);
      }
    }
    if (!list.children.length) {
      const p = document.createElement("p");
      p.className = "hint";
      p.textContent = t("No matching clock.", "没有匹配的时钟。");
      list.append(p);
    }
    list.scrollTop = scroll;
  }
  function commitSelection(draft: ClockDraft) {
    if (draft.mode !== null) {
      autoLocationSerial++;
      pendingLocationReview = null;
      locationPoint = draft.mode === "location" ? draft.point : null;
      saveLocationAnchor(locationPoint);
    }
    rememberCities([draft.id]);
  }
  $("city-save").onclick = () => {
    if (cityMode !== "add") {
      const id =
        homeDraftMode === "browser" ? browserHomeId(homeDraftId) : homeDraftId;
      if (
        !id ||
        !byId.has(id) ||
        (homeDraftMode === "location" && !homeDraftPoint)
      )
        return;
      const draft = {
        id,
        mode: cityMode === "home" ? homeDraftMode : null,
        point: homeDraftPoint,
      };
      $("city-dialog").close();
      if (replacement) {
        replacement.accept(draft);
        return;
      }
      actions.setHome(id, homeDraftMode);
      commitSelection(draft);
      renderCards();
      update();
      return;
    }
    rememberCities(draftCities.filter((id) => !state.others.includes(id)));
    actions.setCities(draftCities);
    $("city-dialog").close();
    renderCards();
    update();
  };
  $("city-dialog").addEventListener(
    "close",
    () => {
      if ($("city-dialog").open) return;
      replacement = undefined;
      draftCities = [];
      homeRequest++;
      homeDraftPoint = null;
    },
    { signal },
  );
  $("city-category").addEventListener(
    "click",
    (event) => {
      const b = targetOf(event).closest<HTMLElement>("button[data-category]");
      if (!b) return;
      cityCategory = b.dataset.category!;
      syncCityCategory();
      $("city-results").scrollTop = 0;
      renderCities();
    },
    { signal },
  );
  $("add").onclick = () => openCity("add");
  $("city-close").onclick = () => $("city-dialog").close();
  $("city-search").oninput = () => {
    $("city-results").scrollTop = 0;
    renderCities();
  };

  const device = {
    get point() {
      return locationPoint;
    },
    set point(p: DevicePoint | null) {
      locationPoint = p;
    },
  };
  function clearLocation() {
    autoLocationSerial++;
    homeRequest++;
    pendingLocationReview = null;
    locationPoint = null;
  }
  function localizePicker() {
    if ($("city-dialog").open) {
      $("city-title").textContent = title();
      syncHomePicker();
      renderCities();
    }
  }

  return {
    chooseClock(change: Replacement) {
      openCity(change.draft.mode === null ? "replace" : "home", change);
    },
    commitSelection,
    localizePicker,
    refreshHomeLocation,
    saveLocationAnchor,
    clearLocation,
    device,
  };
}
