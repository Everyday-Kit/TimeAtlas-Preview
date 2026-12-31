import type { Ports } from "./ports";
import * as E from "../domain/engine";
import type { Clock } from "../domain/types";
import { $, t } from "./dom";
export function mountDatePicker({
  lockedShare,
  finishMotion,
  name,
  state,
  instant,
  openDialog,
  selectTime,
}: Pick<
  Ports,
  | "lockedShare"
  | "finishMotion"
  | "name"
  | "state"
  | "instant"
  | "openDialog"
  | "selectTime"
>) {
  const M = E.MIN;
  let dateCity: Clock | null = null,
    dateChoices: number[] = [];
  type Editor = {
    value: string;
    at?: number;
    choices: (value: string) => number[];
    offset: (at: number) => number;
    accept: (ms: number) => void;
    today: string;
  };
  let editor: Editor | undefined;
  const days = document.createElement("div");
  days.className = "duration-actions";
  $("date-value").after(days);
  function openDate(c: Clock, custom?: Editor) {
    if (lockedShare) return;
    editor = custom;
    days.replaceChildren();
    if (!custom) finishMotion();
    else
      [
        t("Yesterday", "昨天"),
        t("Today", "今天"),
        t("Tomorrow", "明天"),
      ].forEach((label, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "atlas-btn";
        b.textContent = label;
        b.onclick = () => {
          $("date-value").value =
            new Date(Date.parse(custom.today) + (i - 1) * E.DAY)
              .toISOString()
              .slice(0, 10) + ($("date-value").value.slice(10) || "T00:00");
          refreshDate();
        };
        days.append(b);
      });
    dateCity = c;
    $("date-title").textContent = name(c);
    $("date-value").value =
      custom?.value ?? E.inputValue(E.local(instant(), c, state.dst));
    refreshDate();
    openDialog("date-dialog");
  }
  function refreshDate() {
    if (!dateCity) return;
    const p = E.parseInput($("date-value").value);
    dateChoices = p
      ? (editor?.choices($("date-value").value) ??
        E.fromWall(p, dateCity, state.dst))
      : [];
    const error = $("date-error"),
      overlap = $("overlap-field"),
      select = $("overlap-choice");
    error.hidden = dateChoices.length > 0;
    error.textContent = p
      ? t(
          "This local time does not exist due to a timezone transition. Choose another time.",
          "该当地时间因时区切换而不存在，请选择其他时间。",
        )
      : t(
          "Enter a valid date and time between 1900 and 2100.",
          "请输入 1900 至 2100 年间的有效日期时间。",
        );
    $("date-apply").disabled = !dateChoices.length;
    overlap.hidden = dateChoices.length < 2;
    const prior = select.value;
    select.replaceChildren();
    for (const ms of dateChoices) {
      const o = document.createElement("option");
      o.value = String(ms);
      o.textContent =
        "UTC" +
        E.offsetLabel(
          editor?.offset(ms) ?? E.effective(ms, dateCity, state.dst),
        );
      select.append(o);
    }
    if (editor && dateChoices.length > 1) {
      select.prepend(
        new Option(t("Choose earlier or later", "选择较早或较晚时刻"), ""),
      );
      select.value = String(dateChoices.find((at) => at === editor?.at) ?? "");
      $("date-apply").disabled = !select.value;
    } else if (dateChoices.includes(+prior)) select.value = prior;
    else if (dateChoices.includes(Math.floor(instant() / M) * M))
      select.value = String(Math.floor(instant() / M) * M);
  }
  $("overlap-choice").onchange = () => {
    $("date-apply").disabled = !$("overlap-choice").value;
  };
  $("date-value").oninput = refreshDate;
  $("date-close").onclick = () => $("date-dialog").close();
  $("date-apply").onclick = () => {
    if (!dateChoices.length) return;
    const ms =
      dateChoices.length === 1
        ? dateChoices[0]!
        : Number($("overlap-choice").value);
    if (!dateChoices.includes(ms)) return;
    if (editor) editor.accept(ms);
    else selectTime(ms);
    $("date-dialog").close();
  };
  function localizeDate() {
    if ($("date-dialog").open && dateCity) {
      $("date-title").textContent = name(dateCity);
      refreshDate();
    }
  }
  return { openDate, localizeDate };
}
