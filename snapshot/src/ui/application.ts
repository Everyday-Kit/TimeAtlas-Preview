import { mountCardInteractions } from "./card-interactions";
import { mountDatePicker } from "./date-picker";
import { createTimeDisplay } from "./time-display";
import { createTimeFormats } from "./time-formats";
import { mountProfiles } from "./profiles";
import { mountBackup } from "./backup";
import { mountGroups } from "./groups";
import { mountSettings } from "./settings";
import { mountDaylight } from "./daylight-panel";
import { createRenderScheduler } from "../services/render-scheduler";
import { mountPicker } from "./city-picker";
import { mountSharing } from "./sharing";
import { createCardGrid } from "./card-grid";
import { qrShareParam } from "../domain/qr-codec";
import { mountMeeting } from "./meeting";
import { mountRuler } from "./ruler";
import * as E from "../domain/engine";

import { type Clock } from "../domain/types";
import { createSession } from "../state/session";
import { mountDialogs } from "./dialogs";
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
  const { openDialog } = mountDialogs(signal);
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
  const { localLabel, downloadCalendar, openShare, choose } = mountSharing({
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
    openCity,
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
  function finishMotion() {
    endMotion();
  }
  const { disposeMeeting } = mountMeeting(signal, {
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
  const { bundles, sky, loadSelected, exportSky, initAstronomy } =
    createArtwork(signal, () => cardRefs);
  let cardRefs: CardRef[] = [];
  const cardGrid = $("cards");
  function syncSky() {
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
  const { openProfile } = mountProfiles({
    state,
    lockedShare,
    name,
    clock,
    pad,
    actions,
    openDialog,
    finishMotion,
    onSaved(id) {
      const ref = cardRefs.find((card) => card.c.id === id);
      if (ref) {
        cards.syncProfile(ref);
        if (state.showWork)
          cards.syncWork(ref, E.local(instant(), ref.c, state.dst));
      }
    },
  });
  const {
    sorting,
    syncCompactView,
    finishCardRemovals,
    removeCityCard,
    stopCardDrag,
  } = mountCardInteractions(signal, {
    state,
    actions,
    lockedShare,
    update,
    finishMotion,
    cardGrid,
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
    openHome: () => openCity("home"),
    removeCityCard,
  });
  function renderCards() {
    if (device.point && device.point.id !== state.home) device.point = null;
    finishCardRemovals();
    stopCardDrag();
    cardRefs = cards.reconcile(cardRefs, !!device.point && !sharedView);
    observeCards();
    loadSelected();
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
      disposeMeeting();
      disposeSky();
      clearLocation();
      finishCardRemovals();
      stopCardDrag();
    },
  };
}
