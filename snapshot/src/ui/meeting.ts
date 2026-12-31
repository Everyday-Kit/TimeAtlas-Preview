import * as E from "../domain/engine";
import * as G from "../domain/planner";
import * as Q from "../domain/meeting";
import { createMeetingChart, type RunCache } from "./meeting-chart";
import { $, t, zh, targetOf } from "./dom";
import type { Ports } from "./ports";
export function mountMeeting(
  signal: AbortSignal,
  {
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
  }: Pick<
    Ports,
    | "state"
    | "instant"
    | "lockedShare"
    | "clock"
    | "home"
    | "name"
    | "pad"
    | "dateText"
    | "clockLabel"
    | "localLabel"
    | "selectTime"
    | "finishMotion"
    | "openDialog"
    | "openShare"
    | "downloadCalendar"
    | "choose"
  >,
) {
  const { meetingGraphic, clearChart } = createMeetingChart(
    { state, clock, home, name, pad, dateText, clockLabel, localLabel },
    addResultText,
  );
  const M = E.MIN;
  let meetingGeneration = 0,
    meetingChoices: number[] = [],
    meetingPreviewFrame = 0,
    meetingPreviewCache: RunCache = new Map(),
    meetingTrackCache: Map<string, ReturnType<typeof Q.timeline>> = new Map(),
    meetingSliderBounds: ReturnType<typeof Q.centeredBounds> | null = null;
  function addResultText(parent: HTMLElement, tag: string, content: string) {
    const el = document.createElement(tag);
    el.textContent = content;
    parent.append(el);
    return el;
  }
  function meetingButton(
    parent: HTMLElement,
    label: string,
    action: () => void,
  ) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "atlas-btn";
    b.textContent = label;
    b.onclick = action;
    parent.append(b);
    return b;
  }
  function refreshMeetingChoices(preferred: number | null = null) {
    const p = E.parseInput($("meeting-date").value);
    meetingChoices = p ? E.fromWall(p, home(), state.dst) : [];
    const select = $("meeting-overlap"),
      prior = preferred ?? Number(select.value);
    select.replaceChildren();
    for (const ms of meetingChoices) {
      const o = document.createElement("option");
      o.value = String(ms);
      o.textContent = "UTC" + E.offsetLabel(E.effective(ms, home(), state.dst));
      select.append(o);
    }
    if (meetingChoices.includes(prior)) select.value = String(prior);
    $("meeting-overlap-field").hidden = meetingChoices.length < 2;
  }
  const meetingDuration = () =>
    Number(
      $("meeting-duration").querySelector<HTMLInputElement>("input:checked")
        ?.value,
    );
  const meetingMeta = () =>
    Q.meetingMetadata({
      title: $("meeting-name").value,
      description: $("meeting-description").value,
    });
  function syncMeetingMeta() {
    for (const id of ["meeting-name", "meeting-description"] as const) {
      const el = $(id);
      const v = Q.singleLine(el.value).slice(0, el.maxLength);
      if (el.value !== v) el.value = v;
      $(id + "-count").textContent = v.length + " / " + el.maxLength;
    }
  }
  for (const id of ["meeting-name", "meeting-description"] as const)
    $(id).addEventListener("input", syncMeetingMeta, { signal });
  const meetingAligned = () => $("meeting-align").checked;
  const meetingIds = () =>
    Array.from(
      $("meeting-cities").querySelectorAll<HTMLInputElement>("input:checked"),
      (b) => b.value,
    );
  function meetingTarget() {
    return meetingChoices.length === 1
      ? meetingChoices[0]!
      : Number($("meeting-overlap").value);
  }
  function cancelMeetingPreview() {
    if (meetingPreviewFrame) cancelAnimationFrame(meetingPreviewFrame);
    meetingPreviewFrame = 0;
  }
  function queueMeetingPreview() {
    cancelMeetingPreview();
    meetingPreviewFrame = requestAnimationFrame(() => {
      meetingPreviewFrame = 0;
      if ($("meeting-dialog").open) renderPreferredPreview();
    });
  }
  function invalidateMeeting() {
    meetingGeneration++;
    $("meeting-results").replaceChildren();
    $("meeting-status").textContent = "";
    $("meeting-run").disabled = false;
    queueMeetingPreview();
  }
  function syncQuickButtons() {
    const target = meetingTarget(),
      valid = meetingChoices.includes(target),
      now = Date.now();
    // Restrict the native picker by local date, not wall-clock minute: a fall-back
    // transition may repeat an earlier clock time that is actually in the future.
    // The shared UTC guard enforces the exact minute for every selection.
    const minDate =
      G.dateKey(E.local(Q.earliest(now), home(), state.dst)) + "T00:00";
    if ($("meeting-date").min !== minDate) $("meeting-date").min = minDate;
    for (const button of $("meeting-quick").querySelectorAll<HTMLButtonElement>(
      "[data-minutes]",
    )) {
      const base = Number(button.dataset.baseMinutes ?? button.dataset.minutes);
      button.dataset.baseMinutes = String(base);
      const duration = meetingDuration();
      const expanded = duration === 45 || duration === 90;
      const absolute = Math.abs(base);
      const delta =
        Math.sign(base) *
        (expanded && absolute === 30
          ? 45
          : expanded && absolute === 60
            ? 90
            : absolute);
      if (Number(button.dataset.minutes) !== delta) {
        button.dataset.minutes = String(delta);
        const n = Math.abs(delta);
        button.textContent =
          (delta < 0 ? "−" : "+") + (n % 60 === 0 ? n / 60 + "h" : n + "m");
      }
      button.disabled =
        !valid ||
        Q.quickStart(
          target,
          Number(button.dataset.minutes),
          home(),
          state.dst,
          meetingDuration(),
          meetingAligned(),
          now,
        ) === null;
    }
  }
  function syncMeetingSlider(target: number, recenter = false) {
    const slider = $("meeting-slider");
    if (!meetingChoices.includes(target)) {
      meetingSliderBounds = null;
      slider.disabled = true;
      $("meeting-slider-value").textContent = "—";
      syncQuickButtons();
      return;
    }
    if (recenter || !meetingSliderBounds)
      meetingSliderBounds = Q.centeredBounds(target, 120);
    const local = E.local(target, home(), state.dst),
      anchor = meetingSliderBounds.anchor;
    slider.min = "-720";
    slider.max = "720";
    slider.value = String(Math.round((target - anchor) / M));
    slider.disabled = false;
    $("meeting-slider-value").textContent =
      clockLabel(local) +
      (G.dateKey(local) !== G.dateKey(E.local(anchor, home(), state.dst))
        ? " · " + dateText(local, true)
        : "");
    slider.setAttribute("aria-valuetext", localLabel(target, state.home));
    syncQuickButtons();
  }
  function setMeetingStart(
    target: number | null,
    { recenter = false, within = false, exact = false } = {},
  ) {
    if (!Number.isFinite(target) || (!meetingChoices.length && !recenter))
      return false;
    if (target === null) return false;
    const current = meetingTarget(),
      window = meetingSliderBounds,
      now = Date.now(),
      duration = meetingDuration();
    let min = within && window ? window.anchor - 720 * M : -Infinity,
      max = within && window ? window.anchor + 720 * M : Infinity;
    if (exact) {
      if (
        !Q.isFuture(target, now) ||
        (meetingAligned() &&
          !Q.alignedStart(target, home(), state.dst, duration))
      ) {
        syncMeetingSlider(current);
        return false;
      }
    } else {
      target = Q.normalizeStart(
        target,
        home(),
        state.dst,
        duration,
        meetingAligned(),
        now,
        min,
        max,
      );
      // If a long-open dialog has outlived the entire slider window, advance
      // to a valid start and establish a new window instead of retaining the past.
      if (target === null && within && window) {
        target = Q.normalizeStart(
          Q.earliest(now),
          home(),
          state.dst,
          duration,
          meetingAligned(),
          now,
        );
        recenter = true;
      }
      if (target === null) {
        syncMeetingSlider(current);
        return false;
      }
    }
    const value = E.inputValue(E.local(target, home(), state.dst));
    if (!E.parseInput(value) || value > "2100-12-30T23:59") {
      syncMeetingSlider(current);
      return false;
    }
    $("meeting-date").value = value;
    refreshMeetingChoices(target);
    const outside = window && Math.abs(target - window.anchor) > 720 * M;
    syncMeetingSlider(target, recenter || !!outside);
    invalidateMeeting();
    return true;
  }
  function applyMeetingDate() {
    refreshMeetingChoices();
    const target = meetingTarget();
    if (meetingChoices.includes(target)) {
      const adjusted = !Q.isFuture(target, Date.now());
      if (setMeetingStart(target, { recenter: true }) && adjusted)
        $("meeting-status").textContent = t(
          "Start time adjusted to maintain at least 30 minutes' notice.",
          "开始时间已调整，确保至少提前30分钟。",
        );
    } else {
      syncMeetingSlider(target, true);
      invalidateMeeting();
    }
  }
  $("meeting-date").onchange = applyMeetingDate;
  $("meeting-date").addEventListener(
    "blur",
    () => {
      if ($("meeting-dialog").open) applyMeetingDate();
    },
    { signal },
  );
  $("meeting-overlap").onchange = () =>
    setMeetingStart(meetingTarget(), { recenter: true });
  $("meeting-duration").onchange = () => {
    const target = meetingTarget();
    if (!meetingChoices.includes(target) || !setMeetingStart(target))
      invalidateMeeting();
  };
  $("meeting-align").onchange = () => {
    const target = meetingTarget();
    if (
      !meetingChoices.includes(target) ||
      !setMeetingStart(target, { recenter: true })
    )
      invalidateMeeting();
  };
  $("meeting-cities").onchange = invalidateMeeting;
  $("meeting-slider").oninput = () => {
    if (!meetingSliderBounds) return;
    setMeetingStart(
      meetingSliderBounds.anchor + Number($("meeting-slider").value) * M,
      { within: true },
    );
  };
  for (const button of $("meeting-quick").querySelectorAll<HTMLButtonElement>(
    "[data-minutes]",
  ))
    button.onclick = () => {
      const target = meetingTarget(),
        delta = Number(button.dataset.minutes);
      if (!meetingChoices.includes(target)) return;
      const next = Q.quickStart(
        target,
        delta,
        home(),
        state.dst,
        meetingDuration(),
        meetingAligned(),
        Date.now(),
      );
      if (next !== null) setMeetingStart(next, { exact: true });
      else syncQuickButtons();
    };

  // Capture on the persistent preview container, not the SVG that is rebuilt on
  // every slider update. Preserve vertical touch scrolling until horizontal intent.
  const meetingDragHost = $("meeting-preview");
  let meetingDrag: {
    id: number;
    x: number;
    y: number;
    target: number;
    last: number;
    active: boolean;
    width: number;
    minutes: number;
  } | null = null;
  function moveMeetingGraph(event: PointerEvent) {
    const d = meetingDrag;
    if (!d || event.pointerId !== d.id) return;
    const dx = event.clientX - d.x,
      dy = event.clientY - d.y;
    if (!d.active) {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        finishMeetingGraph(event);
        return;
      }
      if (Math.abs(dx) < 5) return;
      d.active = true;
    }
    const target = d.target + Math.round((dx / d.width) * d.minutes) * M;
    if (target !== d.last) {
      d.last = target;
      setMeetingStart(target, { within: true });
    }
    if (event.cancelable) event.preventDefault();
  }
  function finishMeetingGraph(event: PointerEvent) {
    if (!meetingDrag || event.pointerId !== meetingDrag.id) return;
    const id = meetingDrag.id;
    meetingDrag = null;
    if (meetingDragHost.hasPointerCapture(id))
      meetingDragHost.releasePointerCapture(id);
  }
  meetingDragHost.addEventListener(
    "pointerdown",
    (event) => {
      const track = targetOf(event).closest<HTMLElement>(
        ".atlas-meeting-drag-region",
      );
      if (
        !track ||
        !event.isPrimary ||
        event.button !== 0 ||
        !meetingSliderBounds
      )
        return;
      const rect = track
          .querySelector(".atlas-meeting-axis")!
          .getBoundingClientRect(),
        target = meetingTarget();
      if (!rect.width || !meetingChoices.includes(target)) return;
      meetingDrag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        width: (rect.width * 338) / 340,
        minutes: 1440 + meetingDuration(),
        target,
        last: target,
        active: false,
      };
      meetingDragHost.setPointerCapture(event.pointerId);
    },
    { signal },
  );
  meetingDragHost.addEventListener("pointermove", moveMeetingGraph, { signal });
  for (const type of [
    "pointerup",
    "pointercancel",
    "lostpointercapture",
  ] as const)
    meetingDragHost.addEventListener(type, finishMeetingGraph, { signal });

  function updatePreferredAvailability() {
    const card = $("meeting-preview").querySelector<HTMLElement>(
      "[data-meeting-start]",
    );
    if (!card) return;
    const valid = Q.isFuture(Number(card.dataset.meetingStart), Date.now());
    for (const b of card.querySelectorAll<HTMLButtonElement>("button"))
      b.disabled = !valid;
    $("meeting-preview-status").textContent = valid
      ? ""
      : t(
          "This time has passed or starts in less than 30 minutes. Adjust it or request alternatives.",
          "此时间已过去或不足30分钟，请调整时间或查看建议方案。",
        );
  }
  function renderPreferredPreview() {
    const target = meetingTarget(),
      duration = meetingDuration(),
      ids = meetingIds(),
      result = $("meeting-preview");
    document.getElementById("meeting-clock-note")?.remove();
    result.replaceChildren();
    $("meeting-preview-status").textContent = "";
    if (
      !meetingChoices.includes(target) ||
      !Q.MEETING_DURATIONS.includes(duration) ||
      !meetingSliderBounds
    ) {
      $("meeting-preview-status").textContent = t(
        "Choose a valid local date and time.",
        "请选择有效的当地日期和时间。",
      );
      return;
    }
    const warning = document.createElement("p");
    warning.className = "hint";
    warning.hidden = true;

    warning.id = "meeting-clock-note";
    result.before(warning);
    void import("../domain/civil")
      .then((civil) => {
        if (!warning.isConnected || signal.aborted) return;
        const lines = ids.flatMap((id) => {
          const c = clock(id);
          return civil
            .changes(c, Math.min(Date.now(), target), target + duration * M)
            .map(
              (e) =>
                name(c) +
                " · " +
                new Date(e.at).toISOString().slice(0, 16).replace("T", " ") +
                " UTC · " +
                E.offsetLabel(e.before.offset) +
                " → " +
                E.offsetLabel(e.after.offset),
            );
        });
        if (lines.length) {
          warning.hidden = false;
          warning.textContent =
            t(
              "Actual clock changes before or during this meeting",
              "会议前或期间的实际调钟",
            ) +
            " · " +
            lines.join(" / ");
        }
      })
      .catch(() => {});
    try {
      const b = meetingSliderBounds;
      if (meetingTrackCache.size > Math.max(64, ids.length * 3))
        meetingTrackCache.clear();
      if (meetingPreviewCache.size > Math.max(64, ids.length * 6))
        meetingPreviewCache.clear();
      const tracks = ids.map((id) => {
        const k = id + "|" + b.start + "|" + b.end;
        let track = meetingTrackCache.get(k);
        if (!track) {
          track = Q.timeline(b, clock(id), G.profile(state, id), state.dst);
          meetingTrackCache.set(k, track);
        }
        return track;
      });
      explainEstimates(tracks, ids);
      const s = Q.scoreSlot(b, tracks, target, duration);
      if (s)
        renderMeetingSlot(
          result,
          s,
          ids,
          duration,
          t("Preferred Time", "期望时间"),
          true,
          meetingPreviewCache,
        );
      updatePreferredAvailability();
    } catch {
      $("meeting-preview-status").textContent = t(
        "Unable to preview this time.",
        "无法预览此时间。",
      );
    }
  }
  const allow = document.createElement("input"),
    option = document.createElement("label"),
    calendarNote = document.createElement("small");
  function explainEstimates(
    tracks: ReturnType<typeof Q.timeline>[],
    ids: string[],
  ) {
    calendarNote.textContent = tracks.some(
      (track, i) => track.estimated && clock(ids[i]!).type === "city",
    )
      ? t(
          "Some dates use holiday estimates or weekly schedules. Check availability before booking.",
          "部分日期按假日推算或常规排班计算，请在预约前确认。",
        )
      : "";
  }
  allow.type = "checkbox";
  allow.id = "meeting-allow-off";
  allow.onchange = invalidateMeeting;
  option.className = "holiday-check";
  $("meeting-run").before(calendarNote, option);
  function open() {
    option.replaceChildren(
      allow,
      t("Allow Days Off Except Personal Leave", "允许休息日（个人休假除外）"),
    );
    allow.checked = false;
    if (lockedShare) return;
    finishMotion();
    meetingGeneration++;
    cancelMeetingPreview();
    meetingPreviewCache = new Map();
    meetingTrackCache = new Map();
    clearChart();
    meetingSliderBounds = null;
    const now = Date.now(),
      requested = Math.max(Math.ceil(instant() / M) * M, Q.earliest(now));
    $("meeting-duration").querySelector<HTMLInputElement>(
      'input[value="30"]',
    )!.checked = true;
    $("meeting-align").checked = true;
    $("meeting-name").value = "";
    $("meeting-description").value = "";
    syncMeetingMeta();
    const target =
      Q.normalizeStart(requested, home(), state.dst, 30, true, now) ??
      requested;
    $("meeting-date").value = E.inputValue(E.local(target, home(), state.dst));
    refreshMeetingChoices(target);
    $("meeting-basis").textContent = t(
      "Choose a time in " +
        name(home()) +
        ". Drag the slider up to 12 hours earlier or later. All meeting starts must be at least 30 minutes from now, even with alignment off. Select Suggest Alternatives to find nearby options.",
      "选择" +
        name(home()) +
        "的期望时间，向前或向后拖动滑块最多12小时。无论是否对齐，会议开始时间都须距离实际当前时间至少30分钟。点击建议方案查找附近时段。",
    );
    const box = $("meeting-cities");
    box.replaceChildren();
    for (const id of [state.home, ...state.others]) {
      const l = document.createElement("label"),
        b = document.createElement("input");
      b.type = "checkbox";
      b.value = id;
      b.checked = true;
      b.disabled = id === state.home;
      l.append(b, document.createTextNode(name(clock(id))));
      box.append(l);
    }
    $("meeting-results").replaceChildren();
    $("meeting-preview").replaceChildren();
    $("meeting-status").textContent = "";
    $("meeting-preview-status").textContent = "";
    $("meeting-run").disabled = false;
    syncMeetingSlider(target);
    openDialog("meeting-dialog");
    renderPreferredPreview();
  }
  $("meeting-close").onclick = () => $("meeting-dialog").close();
  $("meeting-dialog").addEventListener(
    "close",
    () => {
      meetingGeneration++;
      cancelMeetingPreview();
      $("meeting-run").disabled = false;
      meetingPreviewCache.clear();
      meetingTrackCache.clear();
    },
    { signal },
  );
  // One UTC coordinate system per chart; HTML headings avoid SVG text overflow.
  function renderMeetingSummary(
    card: HTMLElement,
    s: Q.Score,
    ids: readonly string[],
  ) {
    const summary = Q.meetingSummary(s),
      total = ids.length,
      block = document.createElement("div");
    block.className = "atlas-meeting-summary";
    const head = document.createElement("div");
    head.className = "atlas-meeting-summary-head";
    addResultText(head, "strong", t("Meeting Summary", "会议概况"));
    const quality = addResultText(
      head,
      "span",
      summary.rest
        ? t("Rest-time Conflict", "休息时间冲突")
        : summary.contact
          ? t("Partly Outside Work", "部分非工作时间")
          : t("All Within Work", "全部处于工作时间"),
    );
    quality.className = "atlas-meeting-quality";
    quality.dataset.quality = summary.rest
      ? "rest"
      : summary.contact
        ? "contact"
        : "work";
    block.append(head);
    const counts = document.createElement("div");
    counts.className = "atlas-meeting-counts";
    const bar = document.createElement("div");
    bar.className = "atlas-meeting-summary-bar";
    bar.setAttribute("aria-hidden", "true");
    for (const [key, label] of [
      ["work", t("Working", "工作中")],
      ["contact", t("Available", "可联系")],
      ["rest", t("Rest / Off", "休息 / 休息日")],
    ] as const) {
      const item = document.createElement("div");
      item.className = "atlas-meeting-count";
      item.dataset.status = key;
      addResultText(item, "strong", String(summary[key]));
      addResultText(item, "small", label);
      counts.append(item);
      if (summary[key]) {
        const segment = document.createElement("span");
        segment.className = "atlas-schedule-" + key;
        segment.style.flexGrow = String(summary[key]);
        bar.append(segment);
      }
    }
    block.append(counts, bar);
    addResultText(
      block,
      "p",
      t(
        summary.work + "/" + total + " cities working throughout.",
        summary.work + "/" + total + " 个城市全程处于工作时间。",
      ),
    );
    card.append(block);
  }
  function renderMeetingSlot(
    parent: HTMLElement,
    s: Q.Score,
    ids: readonly string[],
    duration: number,
    label: string,
    preferred = false,
    graphicCache: RunCache = new Map(),
  ) {
    const card = document.createElement("article");
    card.className = "atlas-meeting-slot";
    if (preferred) card.classList.add("atlas-preferred-slot");
    card.dataset.meetingStart = String(s.start);
    addResultText(card, "h3", label);
    const range = addResultText(
      card,
      "p",
      Q.compactMeetingRange(
        s.start,
        s.end,
        home(),
        state.dst,
        state.format,
        zh(),
      ),
    );
    range.className = "atlas-meeting-range";
    range.title =
      localLabel(s.start, state.home) + " – " + localLabel(s.end, state.home);
    renderMeetingSummary(card, s, ids);
    meetingGraphic(
      card,
      s,
      ids,
      graphicCache,
      preferred && meetingSliderBounds ? meetingSliderBounds.anchor : s.start,
      preferred,
    );
    for (let i = 0; i < ids.length; i++) {
      const p = s.per[i]!,
        id = ids[i]!;
      let detail = p.outside
        ? t(" · outside work: ", " · 非工作时间：") +
          p.outside +
          t(" min", " 分钟")
        : t(" · working", " · 工作中");
      if (p.before)
        detail += t(" · early: ", " · 提前：") + p.before + t(" min", " 分钟");
      if (p.after)
        detail += t(" · late: ", " · 延后：") + p.after + t(" min", " 分钟");
      if (p.hard)
        detail +=
          t(" · rest/day off: ", " · 休息：") + p.hard + t(" min", " 分钟");
      addResultText(card, "p", name(clock(id)) + detail);
    }
    const actions = document.createElement("div");
    actions.className = "atlas-settings-buttons";
    card.append(actions);
    const fresh = (action: () => void) => () => {
      if (!Q.isFuture(s.start, Date.now())) {
        pruneMeetingResults();
        updatePreferredAvailability();
        return;
      }
      action();
    };
    meetingButton(
      actions,
      t("Select", "选中"),
      fresh(() => {
        choose({
          start: s.start,
          duration,
          ids: [...ids],
          home: state.home,
          meta: meetingMeta(),
        });
        selectTime(s.start);
        $("meeting-dialog").close();
      }),
    );
    meetingButton(
      actions,
      t("Share", "分享"),
      fresh(() => {
        const meta = meetingMeta();
        $("meeting-dialog").close();
        openShare(s.start, ids, "time", duration, meta);
      }),
    );
    meetingButton(
      actions,
      t("Calendar", "日历"),
      fresh(() => downloadCalendar(s.start, s.end, ids, meetingMeta())),
    );
    parent.append(card);
  }
  function pruneMeetingResults() {
    if (!$("meeting-dialog").open) return;
    const target = meetingTarget(),
      now = Date.now();
    const dateInput = $("meeting-date"),
      committed =
        meetingChoices.includes(target) &&
        dateInput.value === E.inputValue(E.local(target, home(), state.dst));
    if (
      committed &&
      document.activeElement !== dateInput &&
      !Q.isFuture(target, now)
    ) {
      if (setMeetingStart(target, { recenter: !meetingSliderBounds })) {
        $("meeting-status").textContent = t(
          "Start time adjusted to maintain at least 30 minutes' notice.",
          "开始时间已调整，确保至少提前30分钟。",
        );
        return;
      }
    }
    syncQuickButtons();
    updatePreferredAvailability();
    let removed = false;
    for (const card of $("meeting-results").querySelectorAll<HTMLElement>(
      "[data-meeting-start]",
    ))
      if (!Q.isFuture(Number(card.dataset.meetingStart), Date.now())) {
        card.remove();
        removed = true;
      }
    if (removed)
      $("meeting-status").textContent = t(
        "Expired options removed. Review times again for updated recommendations.",
        "已移除不足30分钟的方案，请重新查看方案。",
      );
  }
  const timer = window.setInterval(pruneMeetingResults, 1000);
  $("meeting-run").onclick = async () => {
    refreshMeetingChoices();
    const requested = meetingTarget();
    if (
      meetingChoices.includes(requested) &&
      !Q.isFuture(requested, Date.now())
    )
      setMeetingStart(requested, { recenter: true });
    const job = ++meetingGeneration,
      duration = meetingDuration(),
      ids = meetingIds(),
      result = $("meeting-results"),
      status = $("meeting-status");
    result.replaceChildren();
    const target = meetingTarget();
    if (
      !Q.MEETING_DURATIONS.includes(duration) ||
      !meetingChoices.includes(target) ||
      !Q.isFuture(target, Date.now()) ||
      $("meeting-date").value > "2100-12-30T23:59"
    ) {
      status.textContent = t(
        "Choose a valid local time and duration. Skipped DST times are not valid.",
        "请选择有效当地时间和时长。夏令时跳过的时间无效。",
      );
      return;
    }
    $("meeting-run").disabled = true;
    status.textContent = t("Calculating…", "计算中…");
    try {
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (job !== meetingGeneration) return;
      const bounds = Q.nearbyBounds(target, duration, Date.now());
      if (!bounds) {
        status.textContent = t(
          "No future options within six hours. Choose a later preferred time.",
          "前后六小时内没有符合提前30分钟要求的方案，请选择更晚的时间。",
        );
        return;
      }
      const tracks = [];
      for (let i = 0; i < ids.length; i++) {
        if (job !== meetingGeneration) return;
        status.textContent =
          t("Calculating ", "计算中 ") + (i + 1) + "/" + ids.length;
        tracks.push(
          Q.timeline(
            bounds,
            clock(ids[i]!),
            G.profile(state, ids[i]!),
            state.dst,
            allow.checked,
          ),
        );
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      if (job !== meetingGeneration) return;
      explainEstimates(tracks, ids);
      const ranked = Q.recommend(
          bounds,
          tracks,
          target,
          duration,
          Date.now(),
          meetingAligned()
            ? (at) => Q.alignedStart(at, home(), state.dst, duration)
            : null,
        ),
        graphicCache = meetingPreviewCache;
      status.textContent = t(
        "Nearby alternatives starting at least 30 minutes from now.",
        "距离实际当前时间至少30分钟的备选方案。",
      );
      for (const [slots, earlier] of [
        [ranked.earlier, true],
        [ranked.later, false],
      ] as const) {
        if (!slots.length) continue;
        addResultText(
          result,
          "h3",
          earlier
            ? t("Earlier Alternatives", "较早备选")
            : t("Later Alternatives", "较晚备选"),
        ).className = "atlas-meeting-section-title";
        for (const s of slots)
          renderMeetingSlot(
            result,
            s,
            ids,
            duration,
            (earlier ? t("Earlier By ", "提前 ") : t("Later By ", "延后 ")) +
              Math.abs(s.delta) +
              t(" Mins", " 分钟"),
            false,
            graphicCache,
          );
      }
      if (!ranked.earlier.length && !ranked.later.length)
        status.textContent = t(
          "No eligible options. Choose a later preferred time.",
          "没有符合条件的方案，请选择更晚的时间。",
        );
    } catch {
      if (job === meetingGeneration)
        status.textContent = t(
          "Unable to calculate this time.",
          "无法计算该时间。",
        );
    } finally {
      if (job === meetingGeneration) $("meeting-run").disabled = false;
    }
  };

  return {
    open,
    refreshCalendar() {
      if (!$("meeting-dialog").open) return;
      meetingGeneration++;
      meetingPreviewCache.clear();
      meetingTrackCache.clear();
      clearChart();
      $("meeting-results").replaceChildren();
      $("meeting-status").textContent = "";
      $("meeting-run").disabled = false;
      renderPreferredPreview();
    },
    disposeMeeting: () => {
      clearInterval(timer);
      meetingGeneration++;
      cancelMeetingPreview();
    },
  };
}
