import { emptyCalendar, type Calendar } from "../domain/calendar";
import { loadCalendars } from "../services/calendars";
import * as E from "../domain/engine";
import { dateText } from "../domain/preferences";
import { button, el } from "./elements";
import { showDialogStatus } from "./dialogs";
import type { ClockDraft, mountPicker } from "./city-picker";
import type { Ports, Commands } from "./ports";
import { $, t, zh } from "./dom";
import * as G from "../domain/planner";

export function mountProfiles({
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
  moveTo,
  instant,
  requestRemoval,
  onSaved,
  update: calendarReady,
  selectTime,
  clockLabel,
}: Pick<
  Ports,
  | "instant"
  | "update"
  | "selectTime"
  | "clockLabel"
  | "state"
  | "lockedShare"
  | "name"
  | "clock"
  | "pad"
  | "openDialog"
  | "finishMotion"
> &
  Commands<"saveCard"> &
  Pick<
    ReturnType<typeof mountPicker>,
    "chooseClock" | "commitSelection" | "device"
  > & {
    moveTo: (id: string, to: number) => void;
    requestRemoval: (id: string) => void;
    onSaved: (id: string) => void;
  }) {
  const timeField = (n: number) => pad(Math.floor(n / 60)) + ":" + pad(n % 60);
  function parseMinute(s: string) {
    return /^\d{2}:\d{2}$/.test(s)
      ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3))
      : NaN;
  }
  const lines = (s: string) =>
    s
      .split(/\r?\n/)
      .map((v) => v.trim())
      .filter(Boolean);
  function fillProfile(id: string) {
    const pr = G.profile(state, id);
    $("profile-note").value = pr.note;
    $("profile-contacts").value = pr.contacts.join("\n");
    for (const [id, n] of [
      ["work-start", pr.start],
      ["work-end", pr.end],
      ["contact-start", pr.contactStart],
      ["contact-end", pr.contactEnd],
    ] as const)
      $(id).value = timeField(n);
    $("profile-days").replaceChildren();
    for (const day of [1, 2, 3, 4, 5, 6, 0] as const) {
      const l = document.createElement("label"),
        b = document.createElement("input");
      b.type = "checkbox";
      b.value = String(day);
      b.checked = pr.days.includes(day);
      l.append(
        b,
        el("span",
          (zh()
            ? ["日", "一", "二", "三", "四", "五", "六"]
            : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"])[day]!,
        ),
      );
      $("profile-days").append(l);
    }
    $("profile-status").textContent = "";
  }
  function showClock(draft: ClockDraft) {
    const c = clock(draft.id);
    $("profile-city").textContent = name(c);
    const source =
      draft.mode === "browser"
        ? t("Browser", "浏览器")
        : draft.mode === "location"
          ? t("Location", "定位")
          : draft.mode === "manual"
            ? t("Manual", "手动")
            : "";
    const zone =
      c.type === "fixed"
        ? t("Fixed Offset · No DST", "固定偏移 · 无夏令时")
        : c.zone;
    $("profile-source").textContent = [
      source,
      zh() ? c.regionZh : c.region,
      c.lat == null
        ? t("Estimated Sky · 06:00–18:00", "天空按 06:00–18:00 估算")
        : "",
      zone,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  const dialog = $("profile-dialog"),
    tabs = Array.from(dialog.querySelectorAll<HTMLButtonElement>("[role=tab]")),
    basic = dialog.querySelector<HTMLElement>("#details-panel")!,
    annual = dialog.querySelector<HTMLElement>("#year-panel")!,
    nav = annual.querySelector<HTMLElement>(".city-year")!,
    view = annual.querySelector<HTMLElement>(".year-view")!;
  const readDays = () => Array.from(
    $("profile-days").querySelectorAll<HTMLInputElement>("input:checked"),
    (b) => +b.value,
  );
  let generation = 0;
  function openProfile(original: string, holidays = false) {
    const home = original === state.home,
      group = state.activeGroup;
    if (lockedShare || (!home && !state.others.includes(original))) return;
    finishMotion();
    let draft: ClockDraft = {
      id: original,
      mode: home ? state.homeMode : null,
      point:
        home && state.homeMode === "location" && device.point?.id === original
          ? device.point
          : null,
    };
    let changed = false;
    let calendar: Calendar,
      year: number,
      tab = 0;
    const body = dialog.querySelector<HTMLElement>(".atlas-dialog-body")!;
    let holidayDetailsOpen = false, calendarSettingsOpen = false, holidayFilter = 0;
    function reset() {
      holidayDetailsOpen = calendarSettingsOpen = false;
      holidayFilter = 0;
      const c = clock(draft.id);
      calendar = state.calendars?.[c.id]
        ? (structuredClone(state.calendars[c.id]) as Calendar)
        : emptyCalendar();
      year = E.local(instant(), c, state.dst).year;
      view.replaceChildren();
      fillProfile(draft.id);
    }
    function jump(key: string) {
      const c = clock(draft.id);
      const choices = E.fromWall(E.parseInput(key + "T12:00")!, c, state.dst);
      if (choices.length !== 1) {
        $("profile-status").textContent = t(
          "Local noon is skipped or repeated.",
          "当地正午不存在或重复。",
        );
        return;
      }
      if (
        confirm(
          t(
            "Save changes and go to local noon on ",
            "保存修改并跳转到当地正午 ",
          ) +
            dateText(E.parseInput(key + "T12:00")!, zh()) +
            "?",
        )
      ) {
        save(group, original, draft, changed, pos, calendar);
        if (!dialog.open) selectTime(choices[0]!);
      }
    }
    function setYear(n: number, nextFilter?: number) {
      if (view.querySelector("#holiday-name")) {
        nav.querySelector("select")!.value = String(year);
        return;
      }
      year = n;
      void show(tab, nextFilter);
    }
    async function show(i: number, nextFilter?: number) {
      if (i === 1 && view.querySelector("#holiday-name")) {
        $("profile-status").textContent = t(
          "Apply or cancel the calendar edit first.",
          "请先应用或取消日历编辑。",
        );
        return;
      }
      const holidayDetails = view.querySelector<HTMLDetailsElement>(".holiday-details");
      if (holidayDetails) holidayDetailsOpen = holidayDetails.open;
      const calendarSettings = view.querySelector<HTMLDetailsElement>(".holiday-settings");
      if (calendarSettings) calendarSettingsOpen = calendarSettings.open;
      const filterButtons = [...view.querySelectorAll(".holiday-filter-tabs > button[aria-pressed]")];
      const activeFilter = filterButtons.findIndex((button) => button.getAttribute("aria-pressed") === "true");
      if (nextFilter !== undefined) holidayFilter = nextFilter;
      else if (activeFilter >= 0) holidayFilter = activeFilter;
      if (i !== 0) $("profile-status").textContent = "";
      const ticket = ++generation,
        c = clock(draft.id);
      tab = i;
      tabs.forEach((b, j) => {
        b.setAttribute("aria-selected", String(i === j));
        b.tabIndex = i === j ? 0 : -1;
      });
      basic.hidden = i !== 0;
      annual.hidden = i === 0;
      body.scrollTop = 0;
      annual.setAttribute("aria-labelledby", tabs[i]!.id);
      if (!i) return;
      if (i === 2 && view.querySelector("#holiday-name")) return;
      const select = el("select");
      select.setAttribute("aria-label", t("Year", "年份"));
      for (let n = 1900; n <= 2100; n++)
        select.add(new Option(String(n), String(n), false, n === year));
      select.onchange = () => {
        setYear(+select.value);
        nav.querySelector("select")?.focus({ preventScroll: true });
      };
      nav.replaceChildren(
        el("strong", name(c)),
        button(
          "‹",
          () => setYear(year - 1),
          t("Previous Year", "上一年"),
          year <= 1900,
        ),
        select,
        button(
          "›",
          () => setYear(year + 1),
          t("Next Year", "下一年"),
          year >= 2100,
        ),
      );
      showDialogStatus(view);
      try {
        if (i === 1) {
          const mod = await import("./forecast");
          if (ticket === generation)
            mod.cityYear(view, c, instant(), year, clockLabel);
        } else if (c.type === "city") {
          const [mod, loaded] = await Promise.all([
            import("./holidays"),
            loadCalendars([c.id]),
          ]);
          if (loaded) calendarReady();
          const savedProfile = G.profile(state, c.id), days = readDays();
          if (ticket === generation)
            mod.holidays(
              view,
              year,
              G.dateKey(E.local(instant(), c, state.dst)),
              {
                ...savedProfile,
                days,
                defaultDays: savedProfile.defaultDays &&
                  days.length === savedProfile.days.length &&
                  days.every((day) => savedProfile.days.includes(day)),
                calendar,
              },
              calendar,
              jump,
              setYear,
              holidayDetailsOpen,
              calendarSettingsOpen,
              holidayFilter,
            );
        } else
          view.textContent = t(
            "No city jurisdiction. Select a city to use a calendar.",
            "该时钟无明确城市归属，请选择具体城市使用日历。",
          );
      } catch {
        if (ticket === generation)
          view.replaceChildren(button(t("Retry", "重试"), () => show(i)));
      }
    }
    tabs.forEach((b, i) => {
      b.onclick = () => show(i);
      b.onkeydown = (e) => {
        const j = (
          {
            ArrowRight: (i + 1) % 3,
            ArrowLeft: (i + 2) % 3,
            Home: 0,
            End: 2,
          } as Record<string, number>
        )[e.key];
        if (j !== undefined) {
          e.preventDefault();
          tabs[j]!.focus();
          void show(j);
        }
      };
    });
    reset();
    void show(holidays ? 2 : 0);
    showClock(draft);
    $("profile-delete").hidden = home;
    $("profile-delete").onclick = () => {
      if (!home && group === state.activeGroup) requestRemoval(original);
    };
    $("profile-change").onclick = () =>
      chooseClock({
        original,
        draft,
        accept(next) {
          const switched = draft.id !== next.id;
          draft = next;
          if (switched) reset();
          changed = true;
          showClock(draft);
          $("profile-change").focus({ preventScroll: true });
        },
      });
    let pos = state.others.indexOf(original);
    const row = document.createElement("div");
    row.className = "atlas-position";
    row.hidden = home;
    document.querySelector(".atlas-position")?.remove();
    $("profile-source").closest(".atlas-profile-clock")!.after(row);
    const last = state.others.length - 1;
    const label = document.createElement("small");
    const buttons = [
      t("Top", "置顶"),
      t("Up", "上移"),
      t("Down", "下移"),
      t("Bottom", "置底"),
    ].map((title, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "atlas-btn";
      b.textContent = title;
      b.onclick = () => {
        pos = [0, pos - 1, pos + 1, last][i]!;
        refresh();
      };
      return b;
    });
    function refresh() {
      label.textContent = t("Order ", "排序 ") + (pos + 1) + "/" + (last + 1);
      buttons.forEach((b, i) => (b.disabled = pos === (i < 2 ? 0 : last)));
    }
    row.append(label, ...buttons);
    refresh();
    $("profile-save").onclick = () => {
      if (view.querySelector("#holiday-name")) {
        void show(2);
        $("profile-status").textContent = t(
          "Apply or cancel the calendar edit first.",
          "请先应用或取消日历编辑。",
        );
        return;
      }
      save(group, original, draft, changed, pos, calendar);
      if (dialog.open) {
        void show(0);
        $("profile-status").scrollIntoView({ block: "nearest" });
      }
    };
    openDialog("profile-dialog");
  }
  $("profile-cancel").onclick = () => $("profile-dialog").close();
  function save(
    group: string,
    original: string,
    draft: ClockDraft,
    changed: boolean,
    pos: number,
    calendar: Calendar,
  ) {
    try {
      const pr = G.validateProfile({
        note: $("profile-note").value.trim(),
        contacts: lines($("profile-contacts").value),
        start: parseMinute($("work-start").value),
        end: parseMinute($("work-end").value),
        contactStart: parseMinute($("contact-start").value),
        contactEnd: parseMinute($("contact-end").value),
        days: readDays(),
      });
      if (
        !actions.saveCard(
          group,
          original,
          draft.id,
          draft.mode,
          pr,
          clock(draft.id).type === "city" ? calendar : undefined,
        )
      ) {
        $("profile-status").textContent = t(
          "Clock unavailable or already listed.",
          "时钟不可用或已在列表中。",
        );
        return;
      }
    } catch {
      $("profile-status").textContent = t(
        "Check the time ranges and contact lengths.",
        "请检查时间范围及联系人长度。",
      );
      return;
    }
    if (changed) commitSelection(draft);
    $("profile-dialog").close();
    onSaved(draft.id);
    if (pos >= 0) moveTo(draft.id, pos);
  }
  return { openProfile };
}
