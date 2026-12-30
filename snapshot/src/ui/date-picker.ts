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
  function openDate(c: Clock) {
    if (lockedShare) return;
    finishMotion();
    dateCity = c;
    $("date-title").textContent = name(c);
    $("date-value").value = E.inputValue(E.local(instant(), c, state.dst));
    refreshDate();
    openDialog("date-dialog");
  }
  function refreshDate() {
    if (!dateCity) return;
    const p = E.parseInput($("date-value").value);
    dateChoices = p ? E.fromWall(p, dateCity, state.dst) : [];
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
        "UTC" + E.offsetLabel(E.effective(ms, dateCity, state.dst));
      select.append(o);
    }
    if (dateChoices.includes(+prior)) select.value = prior;
    else if (dateChoices.includes(Math.floor(instant() / M) * M))
      select.value = String(Math.floor(instant() / M) * M);
  }
  $("date-value").oninput = refreshDate;
  $("date-close").onclick = () => $("date-dialog").close();
  $("date-apply").onclick = () => {
    if (!dateChoices.length) return;
    const ms =
      dateChoices.length === 1
        ? dateChoices[0]!
        : Number($("overlap-choice").value);
    if (!dateChoices.includes(ms)) return;
    selectTime(ms);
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
