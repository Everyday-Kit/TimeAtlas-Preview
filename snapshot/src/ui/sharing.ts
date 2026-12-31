import * as E from "../domain/engine";
import * as Q from "../domain/meeting";
import { encodeShare } from "../domain/share-codec";
import { type Metadata } from "../domain/types";
import { $, t } from "./dom";
import type { Ports, Selection } from "./ports";
import type { ShareImage } from "./share-image";
export function mountSharing({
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
  artwork,
  prepareAstronomy,
  prepareCard,
  addSolarRows,
  diskIcon,
}: Pick<
  Ports,
  | "state"
  | "instant"
  | "lockedShare"
  | "clock"
  | "openDialog"
  | "finishMotion"
  | "clockLabel"
  | "dateText"
  | "name"
> & { withTools: (run: () => void) => void } & Pick<
    ShareImage,
    "artwork" | "prepareAstronomy" | "prepareCard" | "addSolarRows" | "diskIcon"
  >) {
  const M = E.MIN;
  let shareInstant = 0,
    shareIds: readonly string[] = [],
    sharedDuration: number | null = null,
    sharedMetadata: Metadata = {},
    selectedMeeting: Selection | null = null,
    shareFixedDuration = false;
  const kindInputs = () =>
    Array.from(
      $("share-kind").querySelectorAll<HTMLInputElement>(
        'input[name="share-kind"]',
      ),
    );
  const kind = () =>
    kindInputs().find((input) => input.checked)?.value || "tool";
  function publicURL(kind: string) {
    if (kind === "image") kind = "time";
    const url = new URL("./", location.href);
    url.hash = "";
    if (lockedShare || kind !== "tool") {
      const payload = Q.sharePayload(
        state,
        shareInstant,
        clock("browser-local"),
        lockedShare ? "time" : kind,
        shareIds,
        Q.shareOptions(kind, sharedDuration, shareFixedDuration).duration,
        sharedMetadata,
      );
      // Old JSON links could contain seconds; preserve their exact fixed instant.
      if (lockedShare && lockedShare.instant % M !== 0) {
        payload.instant = lockedShare.instant;
        url.searchParams.set("atlas", JSON.stringify(payload));
      } else url.searchParams.set("s", encodeShare(payload));
    }
    return url.href;
  }
  function syncShareOptions() {
    const config = Q.shareOptions(kind(), sharedDuration, shareFixedDuration);
    $("share-duration-field").hidden = !config.choose;
    $("share-duration-summary").hidden = !config.summary;
    $("share-duration-summary").textContent = config.summary
      ? t("Meeting Duration: ", "会议时长：") +
        config.duration +
        t(" Mins", " 分钟")
      : "";
    $("share-calendar").hidden = !config.calendar;
    $("share-png-layout").hidden = kind() !== "image";
    $("share-export-png").hidden = kind() !== "image";
    $("share-send").hidden = kind() === "image";
    $("share-export-qr").hidden = kind() === "image";
    return config;
  }
  function refreshShare() {
    syncShareOptions();
    const field = $("share-url"),
      status = $("share-dialog-status");
    try {
      field.value = publicURL(kind());
      status.textContent = "";
    } catch {
      field.value = "";
      status.textContent = t("Unable to create link.", "无法生成链接。");
    }
  }
  function localLabel(ms: number, id: string) {
    const c = clock(id),
      p = E.local(ms, c, state.dst);
    return (
      dateText(p) +
      " " +
      clockLabel(p) +
      " (UTC" +
      E.offsetLabel(E.effective(ms, c, state.dst)) +
      ")"
    );
  }
  function selectedCityText(
    ms: number,
    ids: readonly string[],
    end: number | null = null,
  ) {
    return ids
      .map((id) => {
        const c = clock(id),
          start = E.local(ms, c, state.dst),
          offset = E.effective(ms, c, state.dst);
        let value = dateText(start) + " " + clockLabel(start);
        let suffix = "UTC" + E.offsetLabel(offset);
        if (end !== null) {
          const finish = E.local(end, c, state.dst),
            endOffset = E.effective(end, c, state.dst);
          const sameDate =
            start.year === finish.year &&
            start.month === finish.month &&
            start.day === finish.day;
          value +=
            " – " +
            (sameDate ? "" : dateText(finish) + " ") +
            clockLabel(finish);
          if (endOffset !== offset)
            suffix += " → UTC" + E.offsetLabel(endOffset);
        }
        return name(c) + "\n" + value + " (" + suffix + ")";
      })
      .join("\n\n");
  }
  function downloadCalendar(
    start: number,
    end: number,
    ids: readonly string[],
    metadata: Metadata = {},
  ) {
    const meta = Q.meetingMetadata(metadata);
    const data = Q.calendar({
      start,
      end,
      title: meta.title || "TimeAtlas Meeting",
      description: [meta.description, selectedCityText(start, ids, end)]
        .filter(Boolean)
        .join("\n\n"),
      uid:
        (globalThis.crypto?.randomUUID?.() ||
          Date.now() + "-" + Math.random()) + "@timeatlas",
      now: Date.now(),
    });
    const url = URL.createObjectURL(
        new Blob([data], { type: "text/calendar;charset=utf-8" }),
      ),
      a = document.createElement("a");
    a.href = url;
    a.download = "TimeAtlas-meeting.ics";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function copyOrShow(value: string, status: HTMLElement) {
    try {
      await navigator.clipboard.writeText(value);
      status.textContent = t("Copied", "已复制");
    } catch {
      const field = $("share-url");
      field.value = value;
      field.focus();
      field.select();
      status.textContent = t(
        "Select and copy the text above.",
        "请选择并复制上方文字。",
      );
    }
  }
  function openShare(
    ms: number,
    ids: readonly string[],
    kind = "tool",
    duration: number | null = null,
    metadata: Metadata = {},
  ) {
    finishMotion();
    if (lockedShare) {
      ms = lockedShare.instant;
      ids = lockedShare.ids;
      kind = kind === "image" ? "image" : "time";
      duration = lockedShare.duration;
      metadata = lockedShare;
    }
    shareInstant = lockedShare ? ms : Math.floor(ms / M) * M;
    shareIds = [...ids];
    sharedDuration = duration;
    sharedMetadata = Q.meetingMetadata(metadata);
    shareFixedDuration = !!lockedShare || duration !== null;
    for (const radio of $(
      "share-png-layout",
    ).querySelectorAll<HTMLInputElement>("input")) {
      radio.checked = radio.value === (state.compact ? "compact" : "expanded");
    }
    for (const input of kindInputs()) {
      input.disabled =
        !!lockedShare && !["time", "image"].includes(input.value);
      input.checked = input.value === kind;
    }
    $("share-duration").querySelector<HTMLInputElement>(
      'input[value="none"]',
    )!.checked = true;
    refreshShare();
    openDialog("share-dialog");
  }
  $("share").onclick = () =>
    withTools(() => {
      const current = instant(),
        selection = selectedMeeting;
      if (
        selection &&
        selection.start === current &&
        selection.home === state.home &&
        selection.ids.every(
          (id) => id === state.home || state.others.includes(id),
        )
      )
        openShare(
          current,
          selection.ids,
          "time",
          selection.duration,
          selection.meta,
        );
      else openShare(current, [state.home, ...state.others], "tool", null);
    });
  function bindShare() {
    $("share-kind").onchange = refreshShare;
    $("share-export-png").onclick = async () => {
      const button = $("share-export-png"),
        status = $("share-dialog-status");
      if (button.disabled) return;
      button.disabled = true;
      status.textContent = t("Preparing image…", "正在生成图片…");
      try {
        const duration = Q.shareOptions(
          "image",
          sharedDuration,
          shareFixedDuration,
        ).duration;
        const payload = Q.sharePayload(
          state,
          shareInstant,
          clock("browser-local"),
          "time",
          shareIds,
          duration,
          sharedMetadata,
        );
        if (lockedShare) payload.instant = lockedShare.instant;
        const root = new URL("./", location.href).href,
          link = publicURL("time");
        const snapshot = {
          instant: shareInstant,
          clocks: shareIds.map(clock),
          home: state.home,
          duration,
          metadata: { ...sharedMetadata },
          dst: state.dst,
          format: state.format,
          showPhase: state.showPhase,
          compact:
            $("share-png-layout").querySelector<HTMLInputElement>(
              "input:checked",
            )?.value === "compact",
          chinese: document.documentElement.lang === "zh-CN",
          artwork,
          prepareAstronomy,
          prepareCard,
          addSolarRows,
          diskIcon,
        };
        const { selectShareQr, exportSharePng } =
          await import("./share-export");
        const { qr } = selectShareQr(root, link, payload);
        await exportSharePng({ ...snapshot, qr });
        status.textContent = t("PNG ready.", "PNG 已生成。");
      } catch (error) {
        status.textContent =
          error instanceof RangeError
            ? t(
                "Too many cities or too much text for one PNG / QR code. Reduce the selection or meeting description.",
                "城市或文字过多，超出单张图片或二维码容量，请减少城市或会议描述。",
              )
            : t("Unable to export PNG. Try again.", "无法导出 PNG，请重试。");
      } finally {
        button.disabled = false;
      }
    };
    $("share-export-qr").onclick = async () => {
      const button = $("share-export-qr"),
        status = $("share-dialog-status");
      if (button.disabled) return;
      button.disabled = true;
      status.textContent = t("Preparing QR code…", "正在生成二维码…");
      try {
        // Snapshot the share selection before loading export modules. Do not use
        // the textarea: Copy City Times may have replaced its contents.
        const selectedKind = kind(),
          link = publicURL(selectedKind);
        const root = new URL("./", location.href).href;
        const fixed =
          !!lockedShare || selectedKind === "time" || selectedKind === "image";
        const payload = fixed
          ? Q.sharePayload(
              state,
              shareInstant,
              clock("browser-local"),
              "time",
              shareIds,
              Q.shareOptions(selectedKind, sharedDuration, shareFixedDuration)
                .duration,
              sharedMetadata,
            )
          : null;
        if (payload && lockedShare) payload.instant = lockedShare.instant;
        const [{ selectShareQr, shareQr }, { exportQrPng }] = await Promise.all(
          [import("../domain/share-qr"), import("./qr-image")],
        );
        // Only fixed-time shares use the compact fragment protocol; live city
        // groups and the application link must preserve their original meaning.
        const qr = payload
          ? selectShareQr(root, link, payload).qr
          : shareQr(link);
        await exportQrPng(qr);
        status.textContent = t("QR code ready.", "二维码已生成。");
      } catch (error) {
        status.textContent =
          error instanceof RangeError
            ? t(
                "Link too long for a QR code. Reduce the selection or meeting description.",
                "链接过长，超出二维码容量，请减少城市或会议描述。",
              )
            : t(
                "Unable to export QR code. Try again.",
                "无法导出二维码，请重试。",
              );
      } finally {
        button.disabled = false;
      }
    };
    $("share-duration").onchange = () => {
      if (shareFixedDuration) return;
      const value =
          $("share-duration").querySelector<HTMLInputElement>(
            "input:checked",
          )?.value,
        d = Number(value);
      sharedDuration = Q.MEETING_DURATIONS.includes(d) ? d : null;
      refreshShare();
    };
    $("share-send").onclick = async () => {
      refreshShare();
      const url = $("share-url").value;
      if (!url) return;
      if (navigator.share) {
        try {
          await navigator.share({
            title:
              kind() === "time"
                ? sharedMetadata.title || "TimeAtlas"
                : "TimeAtlas",
            url,
          });
          return;
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") return;
        }
      }
      await copyOrShow(url, $("share-dialog-status"));
    };
    $("share-copy-times").onclick = () => {
      const d = Q.shareOptions(
        kind(),
        sharedDuration,
        shareFixedDuration,
      ).duration;
      return copyOrShow(
        selectedCityText(
          shareInstant,
          shareIds,
          d === null ? null : shareInstant + d * M,
        ),
        $("share-dialog-status"),
      );
    };
    $("share-calendar").onclick = () => {
      const duration = Q.shareOptions(
        kind(),
        sharedDuration,
        shareFixedDuration,
      ).duration;
      if (duration === null) return;
      downloadCalendar(
        shareInstant,
        shareInstant + duration * M,
        shareIds,
        sharedMetadata,
      );
    };
    $("share-close").onclick = () => $("share-dialog").close();
  }
  $("shared-calendar").onclick = () => {
    if (lockedShare?.duration)
      downloadCalendar(
        lockedShare.instant,
        lockedShare.instant + lockedShare.duration * M,
        lockedShare.ids,
        lockedShare,
      );
  };
  $("shared-reshare").onclick = () =>
    withTools(() => {
      if (lockedShare)
        openShare(
          lockedShare.instant,
          lockedShare.ids,
          "time",
          lockedShare.duration,
        );
    });

  function choose(selection: Selection | null) {
    selectedMeeting = selection;
  }

  return { bindShare, localLabel, downloadCalendar, openShare, choose };
}
