import calculatorCSS from "../styles/atlas/duration.css?url";
import toolsCSS from "../styles/tools.css?url";
import { toolStyle } from "../services/tool-style";
import { mountCardInteractions } from "./card-interactions";
import { mountDatePicker } from "./date-picker";
import { createTimeDisplay } from "./time-display";
import { createTimeFormats } from "./time-formats";

import { mountBackup } from "./backup";
import { mountGroups } from "./groups";
import { mountSettings } from "./settings";
import { mountDaylight } from "./daylight-panel";
import { createRenderScheduler } from "../services/render-scheduler";
import { mountPicker } from "./city-picker";
import { mountSharing } from "./sharing";
import { createCardGrid } from "./card-grid";
import { qrShareParam } from "../domain/qr-codec";
import { loadCalendars } from "../services/calendars";
import { mountRuler } from "./ruler";
import * as E from "../domain/engine";

import { type Clock } from "../domain/types";
import { createSession } from "../state/session";
import { mountDialogs, showDialogStatus } from "./dialogs";
import { $, t, zh } from "./dom";
import { mountSky, type CardRef } from "./sky";
import { createArtwork } from "../data/artwork";
export function mount(signal: AbortSignal) {
  let storageFailed = false;
  const {
    homeDefault,
    browserZone,
    state,
    actions,
    cities,
    byId,
    clock,
    home,
    instant,
    validInstant,
    lockedShare,
    sharedView,
    shareParam,
    browserHomeId,
    canon,
    detected,
    fallback,
    key,
  } = createSession((failed) => {
    storageFailed = failed;
    showStorage();
  });
  const scheduler = createRenderScheduler(signal, instant);
  const { update } = scheduler;
  const { openDialog, insertDialogs } = mountDialogs(signal);
  const M = E.MIN,
    name = (c: Clock) => (zh() ? c.zh : c.en);
  $("shared-notice").hidden = shareParam === null;
  document.body.classList.toggle("atlas-locked-share", !!lockedShare);
  if (shareParam !== null && !sharedView) {
    $("shared-notice").querySelector(".en")!.textContent =
      "Invalid shared link.";
    $("shared-notice").querySelector(".zh")!.textContent = "无效的分享链接。";
  }
  $("shared-exit").onclick = () => {
    const url = new URL(location.href);
    url.searchParams.delete("atlas");
    url.searchParams.delete("s");
    if (qrShareParam(url.hash) !== null) url.hash = "";
    location.replace(url.href);
  };
  window.addEventListener(
    "hashchange",
    (event) => {
      // Scanning another QR in an already open tab can be a same-document navigation.
      if (
        qrShareParam(new URL(event.oldURL).hash) !== null ||
        qrShareParam(new URL(event.newURL).hash) !== null
      )
        location.reload();
    },
    { signal },
  );
  function showStorage() {
    $("storage-status").textContent = storageFailed
      ? t(
          "Browser storage is unavailable. Settings may be lost when you close this page.",
          "浏览器存储不可用，关闭页面后设置可能丢失。",
        )
      : "";
  }
  const formats = createTimeFormats(state);
  const { locale, pad, clockLabel, dateText, dayDelta } = formats;
  const { localLabel, downloadCalendar, openShare, choose, bindShare } =
    mountSharing({
      withTools,
      state,
      instant,
      lockedShare,
      clock,
      openDialog,
      finishMotion,
      clockLabel,
      dateText,
      name,
      artwork: (c) => exportSky(c),
      prepareAstronomy: () => initAstronomy(),
      prepareCard: (ref, ms) => paintExport(ref, ms),
      addSolarRows: (slot, c) => addSolarRows(slot, c),
      diskIcon: () => diskIcon(),
    });
  const {
    chooseClock,
    commitSelection,
    localizePicker,
    refreshHomeLocation,
    saveLocationAnchor,
    clearLocation,
    device,
  } = mountPicker(signal, {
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
  });
  const {
    ruler,
    selectTime,
    finishMotion: endMotion,
    syncPlaybackButton,
    syncDock,
    measureDock,
    drawRuler,
    renderLockedShare,
    reducedMotion,
    playing,
    dragging,
    resetTap,
    disposeRuler,
  } = mountRuler(signal, {
    state,
    home,
    instant,
    lockedShare,
    validInstant,
    localLabel,
    clockLabel,
    dateText,
    dayDelta,
    locale,
    actions,
    update,
    openDate: (c) => openDate(c),
  });
  const { openDate, localizeDate } = mountDatePicker({
    lockedShare,
    finishMotion,
    name,
    state,
    instant,
    openDialog,
    selectTime,
  });
  let calculator:
    | ReturnType<typeof import("./calculator").calculator>
    | undefined;
  let calculatorLoading: Promise<ReturnType<typeof import("./calculator").calculator>> | undefined;
  const duration = $("duration-open");
  function labelDuration() {
    duration.title = t("Duration Calculator", "时长计算");
    duration.setAttribute("aria-label", duration.title);
  }
  labelDuration();
  window.addEventListener("dwk-language", labelDuration, { signal });
  duration.onclick = async () => {
    if (lockedShare) return;
    if (!calculator) showDialogStatus($("duration-body"));
    openDialog("duration-dialog");
    try {
      if (!calculator) {
        calculatorLoading ??= Promise.all([import("./calculator"), toolStyle(calculatorCSS)])
          .then(([mod]) => mod.calculator({
            byId,
            home,
            instant,
            clockLabel,
            chooseClock,
            openDate,
          }));
        calculator = await calculatorLoading;
      }
      if (!signal.aborted && $("duration-dialog").open) calculator();
    } catch (err) {
      calculatorLoading = undefined;
      console.error(err);
      if (!signal.aborted && $("duration-dialog").open)
        $("duration-body").textContent = t("Close and retry.", "请关闭后重试。");
    }
  };
  function finishMotion() {
    endMotion();
  }
  let meeting: ReturnType<typeof import("./meeting").mountMeeting> | undefined;
  const visibleCalendars = () =>
    loadCalendars(
      [state.home, ...state.others].filter((id) => clock(id).type === "city"),
    );
  async function refreshCalendars() {
    if ((await visibleCalendars()) && !signal.aborted) {
      update();
      meeting?.refreshCalendar();
    }
  }
  window.addEventListener("online", refreshCalendars, { signal });
  window.addEventListener("atlas-cached", refreshCalendars, { signal });
  $("meeting-open").onclick = async () => {
    if (lockedShare) return;
    finishMotion();
    const ticket = ++pending;
    try {
      const [mod] = await Promise.all([
        import("./meeting"),
        refreshCalendars(),
        ensureTools(),
      ]);
      if (
        ticket !== pending ||
        signal.aborted ||
        document.querySelector("dialog[open]")
      )
        return;
      meeting ??= mod.mountMeeting(signal, {
        state,
        instant,
        lockedShare,
        clock,
        home,
        name,
        pad,
        dateText,
        clockLabel,
        localLabel,
        selectTime,
        finishMotion,
        openDialog,
        openShare,
        downloadCalendar,
        choose,
      });
      meeting.open();
    } catch {
      $("storage-status").textContent = t(
        "Could not load the planner. Try again.",
        "会议规划加载失败，请重试。",
      );
    }
  };
  const { bundles, sky, loadSelected, exportSky, initAstronomy } =
    createArtwork(signal, () => cardRefs);
  let cardRefs: CardRef[] = [];
  const cardGrid = $("cards");
  function syncSky() {
    cardGrid.classList.toggle("atlas-minimal", !!state.minimalCards);
    cardGrid.classList.toggle("atlas-show-solar", state.showSolar);
    cardGrid.classList.toggle("atlas-show-phase", state.showPhase);
    cardGrid.classList.toggle("atlas-animate-sky", state.animateSky);
    cardGrid.classList.toggle("atlas-sky-paused", document.hidden);
  }
  const {
    observeCards,
    skyDetails,
    diskIcon,
    paintExport,
    openSky,
    addSolarRows,
    disposeSky,
    localizeSky,
  } = mountSky(signal, {
    moving: () => playing() || dragging(),
    scheduler,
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
    getCards: () => cardRefs,
    getPoint: () => device.point,
    setPoint: (p) => {
      device.point = p;
    },
  });
  mountDaylight(signal, {
    addCity: sharedView
      ? undefined
      : (id) => {
          if (id === state.home || state.others.includes(id)) return;
          actions.setCities([...state.others, id]);
          renderCards();
          update();
        },
    scheduler,
    state,
    clock,
    name,
    clockLabel,
    dateText,
    initAstronomy,
    openSky,
  });
  let profiles:
    | ReturnType<typeof import("./profiles").mountProfiles>
    | undefined;
  async function ensureTools() {
    if (profiles) return;
    const tools = (
      await Promise.all([import("./tools"), toolStyle(toolsCSS)])
    )[0];
    if (profiles || signal.aborted) return;
    insertDialogs(tools.html);
    bindShare();
    profiles = tools.mountProfiles({
      selectTime,
      clockLabel,
      update,
      instant,
      state,
      lockedShare,
      name,
      clock,
      pad,
      actions,
      openDialog,
      finishMotion,
      chooseClock,
      commitSelection,
      device,
      moveTo: (id, to) => moveTo(id, to),
      requestRemoval: (id) => requestRemoval(id),
      onSaved(id) {
        renderCards();
        update();
        const ref = cardRefs.find((card) => card.c.id === id);
        ref?.a
          .querySelector<HTMLElement>(".atlas-city-details-trigger")
          ?.focus({ preventScroll: true });
      },
    });
  }
  let pending = 0;
  function withTools(run: () => void) {
    const ticket = ++pending;
    if (profiles) {
      run();
      return;
    }
    finishMotion();
    ensureTools()
      .then(() => {
        if (
          ticket === pending &&
          !signal.aborted &&
          !document.querySelector("dialog[open]")
        )
          run();
      })
      .catch(() => {
        $("storage-status").textContent = t(
          "Close and retry when online.",
          "请联网后重试。",
        );
      });
  }
  const openProfile = (id: string, holidays?: boolean) =>
    withTools(() => profiles!.openProfile(id, holidays));
  const {
    sorting,
    syncCompactView,
    finishCardRemovals,
    requestRemoval,
    moveTo,
    stopCardDrag,
  } = mountCardInteractions(signal, {
    state,
    actions,
    lockedShare,
    update,
    finishMotion,
    cardGrid,
    name,
    clock,
    openDialog,
    playing,
    reducedMotion,
    forgetCard(card) {
      cardRefs = cardRefs.filter((ref) => ref.a !== card);
      observeCards();
    },
    syncControls() {
      for (const { a } of cardRefs) cards.syncControls(a);
    },
  });
  const cards = createCardGrid(cardGrid, {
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
  });
  function renderCards() {
    if (device.point && device.point.id !== state.home) device.point = null;
    finishCardRemovals();
    stopCardDrag();
    cardRefs = cards.reconcile(cardRefs, !!device.point && !sharedView);
    observeCards();
    loadSelected();
    void window.atlasPainted.then(refreshCalendars);
    syncSky();
  }
  const { syncTimeOffset, updateClockChanges, renderTime } = createTimeDisplay({
    state,
    home,
    instant,
    lockedShare,
    formats,
    getCards: () => cardRefs,
    syncWork: cards.syncWork,
    skyDetails,
    ruler,
    playing,
    syncPlaybackButton,
    drawRuler,
    renderLockedShare,
  });
  scheduler.subscribe(renderTime);
  function resetLocation() {
    saveLocationAnchor(null);
    clearLocation();
  }
  function resetSelection() {
    choose(null);
    resetTap();
  }
  function refreshGroup() {
    syncSettings();
    syncGroups();
    renderCards();
    update();
  }
  const { syncSettings, localizeOptions } = mountSettings(signal, {
    ensureTools,
    state,
    lockedShare,
    openDialog,
    actions,
    update,
    finishMotion,
    syncCompactView,
    syncDock,
    syncSky,
    measureDock,
    finishCardRemovals,
    resetLocation,
    resetSelection,
    refreshGroup,
    sorting,
  });
  const { syncGroups } = mountGroups(signal, {
    state,
    lockedShare,
    finishMotion,
    actions,
    openDialog,
    finishCardRemovals,
    clearLocation,
    resetLocation,
    refreshGroup,
    refreshHomeLocation,
  });
  mountBackup(signal, {
    state,
    byId,
    sharedView,
    openDialog,
    finishMotion,
    actions,
    clearLocation,
    refreshGroup,
    refreshHomeLocation,
  });
  let previousLang = zh();
  window.addEventListener(
    "dwk-language",
    () => {
      if (previousLang === zh()) return;
      previousLang = zh();
      syncCompactView();
      syncDock();
      localizeOptions();
      syncGroups();
      cards.localizeCards(cardRefs);
      localizeSky();
      update();
      showStorage();
      localizePicker();
      localizeDate();
    },
    { signal },
  );
  window.addEventListener(
    "pageshow",
    () => {
      measureDock();
      update();
    },
    { signal },
  );
  window.addEventListener("resize", () => update(), { signal });
  document.addEventListener(
    "visibilitychange",
    () => {
      syncSky();
      if (document.hidden) {
        finishCardRemovals();
        stopCardDrag();
        finishMotion();
      } else update();
    },
    { signal },
  );
  window.addEventListener("pagehide", finishMotion, { signal });
  syncSettings();
  syncGroups();
  renderCards();
  actions.persist();
  update();
  refreshHomeLocation();
  let lastMinute = Math.floor(Date.now() / M);
  const ticker = window.setInterval(() => {
    const minute = Math.floor(Date.now() / M);
    if (!document.hidden && minute !== lastMinute) {
      lastMinute = minute;
      if (state.live && !dragging()) update();
      else {
        syncTimeOffset();
        if (state.showDst && state.dst) updateClockChanges();
      }
    }
  }, 1000);

  return {
    update,
    dispose() {
      clearInterval(ticker);
      disposeRuler();
      meeting?.disposeMeeting();
      disposeSky();
      clearLocation();
      finishCardRemovals();
      stopCardDrag();
    },
  };
}
