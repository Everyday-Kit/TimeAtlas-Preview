import type { Ports, Commands } from "./ports";
import { $, t, zh } from "./dom";

import * as P from "../domain/preferences";
export function mountSettings(
  signal: AbortSignal,
  {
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
    ensureTools,
  }: Pick<
    Ports,
    "state" | "lockedShare" | "openDialog" | "update" | "finishMotion"
  > &
    Commands<"preferences" | "reset"> & {
      syncCompactView: () => void;
      syncDock: () => void;
      syncSky: () => void;
      measureDock: () => void;
      finishCardRemovals: () => void;
      resetLocation: () => void;
      resetSelection: () => void;
      refreshGroup: () => void;
      ensureTools: () => Promise<void>;
      sorting: () => boolean;
    },
) {
  function localizeOptions() {
    $("sort-label").textContent = t("Done", "完成");
    $("sort").title = t("Finish Reordering", "完成排序");
    $("sort").setAttribute("aria-label", $("sort").title);
    $("step").setAttribute("aria-label", t("Ruler Step", "刻度步长"));
    for (const option of document.querySelectorAll<HTMLOptionElement>(
      "#settings-dialog option[data-en], #step option[data-en]",
    ))
      option.textContent = zh() ? option.dataset.zh! : option.dataset.en!;
  }
  function syncTypography() {
    const mode = P.typography(state.typography);
    document.documentElement.dataset.atlasTypography = mode;
    for (const radio of $(
      "typography-options",
    ).querySelectorAll<HTMLInputElement>('input[name="atlas-typography"]'))
      radio.checked = radio.value === mode;
  }
  function syncRadio(id: "hour-format" | "offset-mode", value: string) {
    for (const input of $(id).querySelectorAll<HTMLInputElement>('input[type="radio"]'))
      input.checked = input.value === value;
  }
  function radioValue(id: "hour-format" | "offset-mode") {
    return $(id).querySelector<HTMLInputElement>("input:checked")?.value;
  }
  function syncSettings() {
    syncTypography();
    syncCompactView();
    syncDock();
    localizeOptions();
    syncSky();
    $("minimal-cards").checked = !!state.minimalCards;
    $("show-work").checked = state.showWork;
    $("show-solar").checked = state.showSolar;
    $("show-phase").checked = state.showPhase;
    $("show-dst").checked = state.showDst;
    $("animate-sky").checked = state.animateSky;
    $("step").value = String(state.step);
    syncRadio("hour-format", String(state.format));
    $("dst").checked = state.dst;
    syncRadio("offset-mode", state.offsetMode);
  }
  function openSettings() {
    if (lockedShare) return;
    finishMotion();
    syncSettings();
    for (const section of $(
      "settings-dialog",
    ).querySelectorAll<HTMLDetailsElement>(".atlas-settings-fold"))
      section.open = false;
    openDialog("settings-dialog");
  }
  $("sky-show-phase").onchange = () => {
    actions.preferences({ showPhase: $("sky-show-phase").checked });
    $("show-phase").checked = state.showPhase;
    syncSky();
    update();
  };
  $("sky-show-solar").onchange = () => {
    actions.preferences({ showSolar: $("sky-show-solar").checked });
    $("show-solar").checked = state.showSolar;
    syncSky();
    update();
  };
  for (const section of $(
    "settings-dialog",
  ).querySelectorAll<HTMLDetailsElement>(".atlas-settings-fold"))
    section.addEventListener(
      "toggle",
      () => {
        if (!section.open || !$("settings-dialog").open) return;
        requestAnimationFrame(() => {
          if (!section.open || !$("settings-dialog").open) return;
          const body =
              $("settings-dialog").querySelector(".atlas-dialog-body")!,
            b = body.getBoundingClientRect(),
            s = section.getBoundingClientRect();
          if (s.height > b.height - 16) body.scrollTop += s.top - b.top - 8;
          else if (s.bottom > b.bottom - 8)
            body.scrollTop += s.bottom - b.bottom + 8;
          else if (s.top < b.top + 8) body.scrollTop += s.top - b.top - 8;
        });
      },
      { signal },
    );
  $("settings").onclick = openSettings;
  $("settings-close").onclick = () => $("settings-dialog").close();
  for (const id of [
    "step",
    "hour-format",
    "dst",
    "offset-mode",
    "show-work",
    "minimal-cards",
    "show-solar",
    "show-phase",
    "show-dst",
    "animate-sky",
  ] as const) {
    $(id).onchange = () => {
      actions.preferences({
        step: Number($("step").value),
        format: radioValue("hour-format") === "12" ? 12 : 24,
        offsetMode: radioValue("offset-mode") === "utc" ? "utc" : "home",
        dst: $("dst").checked,
        minimalCards: $("minimal-cards").checked,
        showWork: $("show-work").checked,
        showSolar: $("show-solar").checked,
        showPhase: $("show-phase").checked,
        showDst: $("show-dst").checked,
        animateSky: $("animate-sky").checked,
      });
      syncCompactView();
      syncSky();
      update();
    };
  }

  $("typography-options").addEventListener(
    "change",
    (event) => {
      const input = event.target;
      if (
        !(input instanceof HTMLInputElement) ||
        input.name !== "atlas-typography" ||
        !input.checked ||
        !P.typographyModes.includes(input.value)
      )
        return;
      actions.preferences({ typography: input.value });
      syncTypography();
      update();
      // Re-measure after the selected local font has finished loading.
      if (document.fonts?.ready)
        document.fonts.ready.then(() => {
          measureDock();
          update();
        });
    },
    { signal },
  );
  let resetBound = false;
  $("reset-cities").onclick = async () => {
    try {
      await ensureTools();
    } catch {
      $("reset-cities").textContent = t("Retry Reset", "重试重置");
      return;
    }
    if (signal.aborted || !$("settings-dialog").open) return;
    if (!resetBound) {
      bindReset();
      resetBound = true;
    }
    for (const b of resetInputs()) b.checked = false;
    $("reset-groups-choice").disabled = state.groups.length < 2;
    syncReset();
    openDialog("reset-dialog");
  };
  const resetInputs = () =>
    Array.from(
      $("reset-options").querySelectorAll<HTMLInputElement>(
        'input[type="checkbox"]',
      ),
    );
  function syncReset() {
    $("reset-confirm").disabled = !resetInputs().some((b) => b.checked);
  }
  function bindReset() {
    $("reset-options").addEventListener("change", syncReset, { signal });
    $("reset-select-all").onclick = () => {
      const boxes = resetInputs().filter(
          (b) => b.value !== "groups" && !b.disabled,
        ),
        all = boxes.every((b) => b.checked);
      for (const b of boxes) b.checked = !all;
      syncReset();
    };
    $("reset-cancel").onclick = () => $("reset-dialog").close();
    $("reset-confirm").onclick = () => {
      const selected = new Set(
        resetInputs()
          .filter((b) => b.checked && !b.disabled)
          .map((b) => b.value),
      );
      if (!selected.size) return;
      if (
        selected.has("groups") &&
        !window.confirm(
          t(
            "Permanently delete every other group?",
            "永久删除当前分组以外的所有分组？",
          ),
        )
      )
        return;
      finishMotion();
      finishCardRemovals();
      if (selected.has("home")) {
        resetLocation();
      }
      actions.reset(selected);
      if (selected.has("time")) {
        resetSelection();
      }
      refreshGroup();
      $("reset-dialog").close();
    };
  }
  return { syncSettings, localizeOptions };
}
