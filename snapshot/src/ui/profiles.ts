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
  onSaved,
}: Pick<
  Ports,
  | "state"
  | "lockedShare"
  | "name"
  | "clock"
  | "pad"
  | "openDialog"
  | "finishMotion"
> &
  Commands<"profile"> & { onSaved: (id: string) => void }) {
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
  function fillProfile() {
    const pr = G.profile(state, $("profile-city").value);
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
        document.createTextNode(
          (zh()
            ? ["日", "一", "二", "三", "四", "五", "六"]
            : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"])[day]!,
        ),
      );
      $("profile-days").append(l);
    }
    $("profile-rest").value = pr.restDates.join("\n");
    $("profile-status").textContent = "";
  }
  function openProfile(fixedId: string | null = null) {
    if (lockedShare) return;
    const ids = [state.home, ...state.others];
    if (fixedId !== null && !ids.includes(fixedId)) return;
    finishMotion();
    const select = $("profile-city");
    select.replaceChildren();
    select.disabled = fixedId !== null;
    for (const id of ids) {
      const o = document.createElement("option");
      o.value = id;
      o.textContent = name(clock(id));
      select.append(o);
    }
    if (fixedId !== null) select.value = fixedId;
    fillProfile();
    openDialog("profile-dialog");
  }
  $("profiles-open").onclick = () => openProfile();
  $("profile-city").onchange = fillProfile;
  $("profile-cancel").onclick = () => $("profile-dialog").close();
  $("profile-save").onclick = () => {
    try {
      const pr = G.validateProfile({
        note: $("profile-note").value.trim(),
        contacts: lines($("profile-contacts").value),
        start: parseMinute($("work-start").value),
        end: parseMinute($("work-end").value),
        contactStart: parseMinute($("contact-start").value),
        contactEnd: parseMinute($("contact-end").value),
        days: Array.from(
          $("profile-days").querySelectorAll<HTMLInputElement>("input:checked"),
          (b) => +b.value,
        ),
        restDates: [...new Set(lines($("profile-rest").value))],
      });
      const id = $("profile-city").value;
      actions.profile(id, pr);
      onSaved(id);
      $("profile-dialog").close();
    } catch {
      $("profile-status").textContent = t(
        "Check the time ranges, contact lengths and dates.",
        "请检查时间范围、联系人长度和日期格式。",
      );
    }
  };
  return { openProfile };
}
