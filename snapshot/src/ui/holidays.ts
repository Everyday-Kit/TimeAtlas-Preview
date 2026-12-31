import { holidayName, sourceName } from "./holiday-name";
import { el, button } from "./elements";
import { svg, t, zh } from "./dom";
import {
  resolveDay,
  shiftDate,
  validateCalendar,
  type Calendar,
  type Exception,
  type Schedule,
  type Label,
} from "../domain/calendar";
import { compactDateText, dateText } from "../domain/preferences";
import { parseInput } from "../domain/engine";

const format = (key: string, year?: number) => {
  const p = parseInput(key + "T00:00")!;
  return year ? compactDateText(p, year, zh()) : dateText(p, zh());
};
type Row = {
  start: string;
  end: string;
  name: string;
  kind: string;
  custom?: Exception;
  label?: Label;
  effect: string;
  evidence?: string;
};

export function holidays(
  body: HTMLElement,
  year: number,
  selected: string,
  pr: Schedule,
  calendar: Calendar,
  jump: (key: string) => void,
  setYear: (n: number, filter?: number) => void,
  detailsOpen = false,
  settingsOpen = false,
  initialFilter = 0,
) {
  const { data } = pr,
    y = data?.years[year],
    first = year + "-01-01",
    last = year + "-12-31";
  const quality = {
    confirmed: t("Confirmed Calendar", "已核对年度公告"),
    verified: t("Verified Rules", "规则已核实"),
    rules: t("Rule-Based Estimate", "按规则推算"),
    partial: t("Partial Coverage", "部分覆盖"),
    unknown: t("Coverage Unknown", "覆盖未知"),
  }[y?.quality ?? "unknown"];
  const info = el("div", "", "holiday-info");
  info.append(
    el("strong", [year, data?.area, quality].filter(Boolean).join(" · ")),
  );
  const details = el("details", "", "holiday-details"),
    summary = el("summary"),
    detailBody = el("div", "", "holiday-details-body");
  details.open = detailsOpen;
  const syncSummary = () => {
    summary.textContent = details.open
      ? t("Hide Details", "收起详情")
      : t("Show Details", "显示详情");
  };
  syncSummary();
  details.ontoggle = syncSummary;
  details.append(summary, detailBody);
  if (data) {
    const meta = el(
      "small",
      t("Reviewed ", "核对日期 ") + format(data.updated),
    );
    const link = (url: string, label: string) => {
      if (!url.startsWith("https://")) return;
      const a = el("a", label);
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      meta.append(" · ", a);
    };
    if (y?.source)
      link(
        y.source,
        y.quality === "confirmed"
          ? t("Official Notice", "年度公告")
          : t("Legal Basis", "法规依据"),
      );
    else link("https://github.com/vacanza/holidays/tree/v0.111", data.source);
    if (y?.supplement) link(y.supplement, t("Supplement", "补充公告"));
    if (y?.correction) link(y.correction, t("Correction", "修订依据"));
    if (
      data.ref &&
      data.ref !== y?.source &&
      data.ref !== y?.correction &&
      y?.quality !== "confirmed"
    )
      link(data.ref, t("Scope Reference", "适用范围参考"));
    detailBody.append(meta);
  }
  const note = (en: string, cn: string) =>
    detailBody.append(el("small", t(en, cn)));
  if (y?.suspended) {
    const range = y.suspended.map((d) => format(d, year)).join(" → ");
    note(
      range +
        " · Statutory holidays are suspended. Your weekly schedule applies.",
      range + " · 法定节假日休假规定暂停适用，按每周排班计算。",
    );
  }
  if (!y || y.quality === "unknown" || y.quality === "partial")
    note(
      "A hollow dot marks an estimate. Unlisted dates use your weekly schedule.",
      "空心圆点表示估算。未收录日期按每周排班计算。",
    );
  if (y?.quality === "rules")
    note(
      "Dates are projected from rules. Approximate countdowns use ≈.",
      "日期按规则推算，预计倒计时标有 ≈。",
    );
  if (
    y?.quality === "partial" ||
    y?.quality === "rules" ||
    y?.quality === "verified"
  ) {
    switch (data?.limit) {
      case "lunar":
        note(
          "Lunar dates may change after local announcements.",
          "农历或宗教历日期以当地公告为准。",
        );
        break;
      case "regional":
        note(
          "Regional and employer holidays may differ.",
          "地区和雇主安排可能不同。",
        );
        break;
      case "employer":
        note(
          "Your employer may choose different days off.",
          "雇主可另行安排部分休假日期。",
        );
        break;
      case "transfers":
        note(
          "Transfers and working weekends may be missing.",
          "可能缺少补假或周末补班安排。",
        );
        break;
      case "announcements":
        note(
          "Additional closures may be announced locally.",
          "当地临时放假安排可能尚未收录。",
        );
        break;
      case "statutory":
        note(
          "Optional municipal holidays are excluded.",
          "不含可选的市级假日。",
        );
        break;
    }
  }
  if (data?.area === "KZ" && y?.quality === "confirmed")
    note("Transfers assume a five-day workweek.", "补假按每周工作五天计算。");
  if (data?.area === "LK" && y?.quality === "confirmed")
    note("Private-sector days off may differ.", "私营部门的休假安排可能不同。");
  if (data?.area === "ID" && y?.quality === "confirmed")
    note("Collective leave is excluded.", "不含集体休假。");
  if (data?.area === "HK" && y?.quality === "confirmed")
    note(
      "Assumes Christmas Day and Sunday rest. Your employer may differ.",
      "按圣诞节放假、周日休息计算，雇主安排可能不同。",
    );
  if (selected.startsWith(year + "-")) {
    const day = resolveDay(selected, pr);
    const reason = {
      manual: t("Personal Override", "私人排班优先"),
      schedule: t("Weekly Schedule", "每周排班"),
      suspended: t("Weekly Schedule", "每周排班"),
      fallback: t("Weekly Schedule Estimate", "按每周排班估算"),
      tentative: t("Date Awaiting Confirmation", "日期待确认"),
      projection: t("Projected Schedule", "按规则估算排班"),
      fixed: t("Statutory Holiday", "法定假日"),
      official: t("Verified Holiday", "已核实假日"),
      rule: t("Projected Holiday", "推算假日"),
      adjustment: day.estimated
        ? t("Projected Workday", "推算补班")
        : t("Confirmed Workday", "已核实补班"),
      observed: day.estimated
        ? t("Projected Substitute", "推算补假")
        : t("Verified Substitute", "已核实补假"),
    }[day.basis];
    detailBody.append(el("small", format(selected) + " · " + reason));
  }
  const rows: Row[] = [];
  for (const key of Object.keys(y?.days ?? {})) {
    const day = resolveDay(key, pr),
      label = day.label!;
    const name = holidayName(label, zh());
    const evidence =
      day.manual || !day.forced
        ? ""
        : day.basis === "tentative"
          ? t("Tentative", "待确认")
          : day.estimated
            ? t("Rule-Based", "规则推算")
            : day.basis === "fixed"
              ? t("Statutory", "法定")
              : t("Verified", "已核实");
    const effect =
      day.manual === "work"
        ? t("Overridden · Working Day", "已覆盖 · 上班")
        : day.manual === "off"
          ? t("Overridden · Day Off", "已覆盖 · 休息")
          : !day.forced
            ? t("Ignored", "已忽略")
            : "";
    const prev = rows.at(-1);
    if (
      prev &&
      label[2] !== "work" &&
      prev.label === label &&
      prev.effect === effect &&
      prev.evidence === evidence &&
      shiftDate(prev.end, 1) === key
    )
      prev.end = key;
    else
      rows.push({
        start: key,
        end: key,
        name,
        label,
        kind: label[2],
        effect,
        evidence,
      });
  }
  for (const e of calendar.entries)
    if (e.end >= first && e.start <= last)
      rows.push({
        start: e.start < first ? first : e.start,
        end: e.end > last ? last : e.end,
        name: e.name,
        kind: e.type,
        custom: e,
        effect: "",
      });
  rows.sort((a, b) => a.start.localeCompare(b.start));
  const nextKeys = new Set(
    calendar.entries
      .filter((e) => e.type === "off" && e.end >= selected)
      .map((e) => (e.start < selected ? selected : e.start)),
  );
  for (const yr of Object.values(data?.years ?? {}))
    for (const key of Object.keys(yr.days))
      if (key >= selected) nextKeys.add(key);
  for (const key of [...nextKeys].sort()) {
    const day = resolveDay(key, pr);
    if (day.forced !== "off") continue;
    const label = day.label;
    const name =
      day.custom?.map((e) => e.name).join(" / ") ||
      (label && holidayName(label, zh()));
    const heading = t("Next Listed Holiday: ", "下一收录假日：") + format(key);
    const next = button("", () => jump(key), heading + " · " + (name ?? ""));
    next.classList.add("next-holiday");
    next.append(
      el("span", heading),
      el("strong", name ?? ""),
    );
    if (!selected.startsWith(year + "-"))
      detailBody.append(
        el(
          "small",
          t("From selected date · ", "从所选日期起 · ") + format(selected),
        ),
      );
    info.append(next);
    break;
  }
  if (detailBody.childElementCount) info.append(details);
  const tools = el("div", "", "holiday-tools astro-tabs holiday-filter-tabs"),
    list = el("div", "", "holiday-list"),
    editor = el("div", "", "holiday-editor");
  const settings = el("details", "", "holiday-settings"),
    settingsSummary = el("summary"),
    settingsStatus = el("small", "", "holiday-settings-status"),
    settingsBody = el("div", "", "holiday-settings-body");
  settings.open = settingsOpen;
  settingsSummary.append(
    el("strong", t("Calendar Settings", "日历设置")),
    settingsStatus,
  );
  const onOff = (value: boolean) => value ? t("On", "开启") : t("Off", "关闭");
  settingsStatus.textContent =
    t("Public Holidays: ", "公共假日：") + onOff(calendar.holidays) +
    t(" · Adjustments: ", " · 调休：") + onOff(calendar.adjustments);
  settings.append(settingsSummary, settingsBody);
  for (const [key, id, title] of [
    ["holidays", "include-holidays", t("Include Public Holidays", "计入公共假日")],
    ["adjustments", "include-adjustments", t("Include Official Workday Adjustments", "计入官方调休上班")],
  ] as const) {
    const label = el("label", "", "holiday-check"), check = el("input");
    check.type = "checkbox";
    check.id = id;
    check.checked = calendar[key];
    label.append(check, document.createTextNode(title));
    settingsBody.append(label);
    check.onchange = () => {
      calendar[key] = check.checked;
      holidays(body, year, selected, pr, calendar, jump, setYear, details.open, true, filter);
      body.querySelector<HTMLInputElement>("#" + id)?.focus({ preventScroll: true });
    };
  }
  body.replaceChildren(info, settings, tools, editor, list);
  let filter = initialFilter;
  const filters = [
    t("All", "全部"),
    t("Public", "公共日历"),
    t("Custom", "自定义"),
  ].map((s, i) =>
    button(s, () => {
      filter = i;
      draw();
    }),
  );
  const add = button(t("+ Add", "+ 添加"), () => edit());
  add.id = "holiday-add";
  for (const control of [...filters, add]) control.classList.remove("atlas-btn");
  tools.setAttribute("role", "group");
  tools.setAttribute("aria-label", t("Holiday Filters and Actions", "节假日筛选与操作"));
  add.setAttribute("aria-haspopup", "dialog");
  tools.append(...filters, add);
  function edit(e?: Exception) {
    if (editor.childElementCount) return;
    const trigger = document.activeElement instanceof HTMLElement
      ? document.activeElement : add;
    const dialog = el("dialog", "", "atlas-dialog");
    dialog.id = "holiday-edit-dialog";
    dialog.setAttribute("aria-labelledby", "holiday-edit-title");
    const header = el("div", "", "atlas-dialog-header");
    const heading = el("h2", e ? t("Edit Calendar Entry", "编辑日历记录") : t("Add Calendar Entry", "添加日历记录"));
    heading.id = "holiday-edit-title";
    heading.tabIndex = -1;
    heading.autofocus = true;
    const closeButton = button("", () => close(), t("Close", "关闭"));
    closeButton.classList.add("atlas-dialog-x");
    const icon = svg("svg", { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": 1.8, "stroke-linecap": "round", "aria-hidden": "true" });
    icon.append(svg("path", { d: "m6 6 12 12M18 6 6 18" }));
    closeButton.append(icon);
    header.append(heading, closeButton);
    const fields = el("div", "", "atlas-dialog-body holiday-edit-fields");
    dialog.append(header, fields);
    const field = (title: string, type: string, value: string, id: string) => {
      const l = el("label", title, "field"),
        input = el("input");
      input.type = type;
      input.value = value;
      input.id = "holiday-" + id;
      if (type === "date") {
        input.min = "1900-01-01";
        input.max = "2100-12-31";
      }
      l.append(input);
      fields.append(l);
      return input;
    };
    const name = field(t("Name", "名称"), "text", e?.name ?? "", "name");
    name.maxLength = 120;
    const kind = el("fieldset", "", "atlas-duration-field");
    kind.append(el("legend", t("Day Type", "日期类型")));
    const choices = el("div", "", "atlas-duration-options");
    choices.id = "holiday-type";
    for (const [value, title] of [
      ["off", t("Day Off", "休息日")],
      ["work", t("Working Day", "工作日")],
    ] as const) {
      const label = el("label"), input = el("input");
      input.type = "radio";
      input.name = "holiday-type";
      input.value = value;
      input.checked = value === (e?.type ?? "off");
      label.append(input, el("span", title));
      choices.append(label);
    }
    kind.append(choices);
    fields.append(kind);
    const start = field(
      t("Start Date", "开始日期"),
      "date",
      e?.start ?? (selected.startsWith(String(year)) ? selected : first),
      "start",
    );
    const end = field(
      t("End Date (Inclusive)", "结束日期（含）"),
      "date",
      e?.end ?? start.value,
      "end",
    );
    let prior = start.value;
    start.onchange = () => {
      if (end.value === prior || !end.value) end.value = start.value;
      prior = start.value;
    };
    const error = el("small");
    error.setAttribute("role", "alert");
    function cleanup() {
      if (!dialog.isConnected) return;
      dialog.remove();
      (trigger.isConnected && trigger !== document.body ? trigger : add).focus({ preventScroll: true });
    }
    function close() {
      dialog.close();
      cleanup();
    }
    dialog.addEventListener("close", cleanup, { once: true });
    const apply = button(t("Apply", "应用"), () => {
      try {
        const item = {
          id: e?.id ?? crypto.randomUUID(),
          start: start.value,
          end: end.value,
          type: choices.querySelector<HTMLInputElement>("input:checked")!.value,
          name: name.value,
        };
        calendar.entries = validateCalendar({
          ...calendar,
          entries: [...calendar.entries.filter((x) => x !== e), item],
        }).entries;
        close();
        setYear(+item.start.slice(0, 4), e ? filter : 2);
      } catch (err) {
        error.textContent =
          err instanceof Error && err.message === "overlap"
            ? t(
                "Resolve the overlapping working day and day off first.",
                "工作日与休息日重叠，请先调整日期。",
              )
            : t(
                "Enter a name and a valid date range.",
                "请输入名称和有效的日期范围。",
              );
      }
    });
    apply.id = "holiday-apply";
    apply.classList.add("primary");
    const actions = el("div", "", "dialog-actions atlas-fixed-footer");
    actions.append(button(t("Cancel", "取消"), close, t("Cancel Edit", "取消编辑")), apply);
    fields.append(error);
    dialog.append(actions);
    editor.append(dialog);
    dialog.showModal();
    heading.focus({ preventScroll: true });
  }
  function draw() {
    filters.forEach((b, i) =>
      b.setAttribute("aria-pressed", String(i === filter)),
    );
    const visible = rows.filter(
      (r) => !filter || !!r.custom === (filter === 2),
    );
    list.replaceChildren(
      el(
        "small",
        visible.length
          ? t(visible.length + " entries", visible.length + " 条记录")
          : t("No entries to display.", "暂无可显示的记录。"),
      ),
    );
    for (const row of visible) {
      const { custom, start, end } = row,
        box = el("div", "", "holiday-row"),
        title = el("strong", row.name);
      const n = (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
      const date = button(
        format(start, year) +
          (n > 1 ? " → " + format(end, year) + " · " + n + t("d", "天") : ""),
        () => jump(start),
        t("Go to Date · ", "跳转到日期 · ") + format(start),
      );
      date.classList.add("holiday-jump");
      const kind =
        row.kind === "work"
          ? custom
            ? t("Working Day", "工作日")
            : t("Adjusted Workday", "调休上班")
          : t("Day Off", "休息日");
      box.append(
        title,
        date,
        el(
          "small",
          [
            custom ? t("Custom", "自定义") : t("Public Calendar", "公共日历"),
            kind === row.name ? "" : kind,
            row.evidence,
            row.effect,
          ]
            .filter(Boolean)
            .join(" · "),
        ),
      );
      if (row.label) {
        const source = el("details", "", "holiday-source");
        source.append(
          el("summary", t("Source Name", "来源名称")),
          el("small", sourceName(row.label)),
        );
        box.append(source);
      }
      if (custom) {
        const actions = el("div", "", "holiday-tools");
        actions.append(
          button(t("Edit", "编辑"), () => edit(custom)),
          button(t("Delete", "删除"), () => {
            if (!confirm(t("Delete this entire entry?", "删除此条完整记录？")))
              return;
            calendar.entries = calendar.entries.filter((x) => x !== custom);
            setYear(year);
          }),
        );
        box.append(actions);
      }
      list.append(box);
    }
  }
  draw();
}
