import type { Ports } from "./ports";
import * as E from "../domain/engine";
import * as P from "../domain/preferences";
import * as Q from "../domain/meeting";
import * as Z from "../data/zones";
import * as C from "../domain/clock-change";
import type { Clock, Wall } from "../domain/types";
import { $, t, zh, setText } from "./dom";
import { nonGeo, type createCardGrid } from "./card-grid";
import type { CardRef } from "./sky";
import type { createTimeFormats } from "./time-formats";
import type { mountRuler } from "./ruler";

type DisplayPorts = Pick<Ports, "state" | "home" | "instant" | "lockedShare"> &
  Pick<
    ReturnType<typeof mountRuler>,
    | "ruler"
    | "playing"
    | "syncPlaybackButton"
    | "drawRuler"
    | "renderLockedShare"
  > & {
    formats: ReturnType<typeof createTimeFormats>;
    getCards: () => CardRef[];
    syncWork: ReturnType<typeof createCardGrid>["syncWork"];
    skyDetails: () => void;
  };
type Change = ReturnType<typeof C.nextChange>;
export function createTimeDisplay({
  state,
  home,
  instant,
  lockedShare,
  formats,
  getCards,
  syncWork,
  skyDetails,
  ruler,
  playing,
  syncPlaybackButton,
  drawRuler,
  renderLockedShare,
}: DisplayPorts) {
  const M = E.MIN;
  const { clockText, meridiem, clockLabel, dateText, dayDelta } = formats;
  function dayRelation(delta: number) {
    return delta === -1
      ? t("Yesterday", "昨天")
      : delta === 1
        ? t("Tomorrow", "明天")
        : delta > 1
          ? "+" + delta + t(" days", " 天")
          : delta < -1
            ? delta + t(" days", " 天")
            : "";
  }
  function period(p: Wall) {
    return p.hour < 6 || p.hour >= 19
      ? "night"
      : p.hour < 8
        ? "dawn"
        : p.hour >= 17
          ? "dusk"
          : "day";
  }
  const clockChanges = new Map<string, { until: number; change: Change }>();
  function upcomingChange(city: Clock, now: number) {
    if (Number.isInteger(city.fixedOffset)) return null;
    const cached = clockChanges.get(city.zone);
    if (
      cached &&
      now < cached.until &&
      (!cached.change || cached.change.at > now)
    )
      return cached.change;
    const change = C.nextChange(now, city);
    clockChanges.set(city.zone, { change, until: now + 60 * M });
    return change;
  }
  function clockChangeLabel(change: Change, now: number) {
    const count = C.countdown(change, now);
    if (!count || !change) return "";
    const unit = {
      day: t(count.value === 1 ? "day" : "days", "天"),
      hour: t(count.value === 1 ? "hour" : "hours", "小时"),
      minute: t(count.value === 1 ? "min" : "mins", "分钟"),
    }[count.unit];
    const magnitude = Math.abs(change.delta),
      h = Math.floor(magnitude / 60),
      m = magnitude % 60;
    const delta =
      (change.delta > 0 ? "+" : "−") + (h ? h + "h" : "") + (m ? m + "m" : "");
    return zh()
      ? "时钟变更 · " + count.value + unit + "后 · " + delta
      : "Clock change in " + count.value + " " + unit + " · " + delta;
  }
  function updateClockChanges(now = Date.now()) {
    for (const { c, changeLabel } of getCards()) {
      if (!state.showDst || !state.dst) {
        changeLabel.hidden = true;
        continue;
      }
      const change = upcomingChange(c, now),
        label = clockChangeLabel(change, now);
      changeLabel.hidden = !label;
      changeLabel.textContent = label;
      if (label && change) {
        const p = E.local(change.at, c, true);
        changeLabel.title =
          dateText(p) +
          " " +
          clockLabel(p) +
          " · UTC" +
          E.offsetLabel(change.from) +
          " → UTC" +
          E.offsetLabel(change.to);
      }
    }
  }

  let lastDisplayMinute: number | null = null;

  function syncTimeOffset(ms = instant()) {
    const el = $("atlas-time-offset"),
      collapsed = $("atlas-collapsed-offset"),
      hide = state.live || !!lockedShare;
    el.hidden = hide || state.dockCollapsed;
    collapsed.hidden = hide || !state.dockCollapsed;
    const homeOffset = getCards().find((ref) => ref.homeOffset)?.homeOffset;
    if (homeOffset) homeOffset.hidden = hide;
    if (hide) return;
    const delta = Q.elapsedOffset(ms, Date.now()),
      parts = [],
      compactParts = [];
    // Relative elapsed time uses fixed 365-day years, not calendar anniversaries.
    const years = Math.floor(delta.days / 365),
      days = delta.days % 365;
    if (years) {
      parts.push(years + t("y", "年"));
      compactParts.push(years + t("y", "年"));
    }
    if (days) {
      parts.push(days + t("d", "天"));
      compactParts.push(days + t("d", "天"));
    }
    if (delta.hours) {
      parts.push(delta.hours + t("h", "时"));
      compactParts.push(delta.hours + t("h", "时"));
    }
    if (delta.remainder || !parts.length) {
      parts.push(delta.remainder + t("m", "分"));
      compactParts.push(delta.remainder + t("m", "分"));
    }
    const short =
      delta.minutes === 0
        ? t("0m", "0分")
        : (delta.minutes < 0 ? "−" : "+") + parts.join(t(" ", ""));
    const value =
      delta.minutes === 0
        ? t("Current minute", "当前分钟")
        : short + t(" from now", "(距今)");
    if (homeOffset) {
      const amount =
        delta.minutes === 0
          ? t("0m", "0分")
          : (delta.minutes < 0 ? "−" : "+") + compactParts.join(t(" ", ""));
      setText(homeOffset.querySelector(".atlas-home-offset-amount"), amount);
      setText(
        homeOffset.querySelector(".atlas-home-offset-caption"),
        t("From Now", "距离现在"),
      );
      homeOffset.title = value;
      homeOffset.setAttribute("aria-label", value);
    }
    for (const label of [el, collapsed] as const) {
      setText(label, value);
      if (label.title !== value) label.title = value;
      label.dataset.direction =
        delta.minutes < 0 ? "past" : delta.minutes > 0 ? "future" : "same";
    }
  }
  function renderTime(force: boolean) {
    const stepLabel =
      state.step === 1440
        ? t("1 Day", "1 天")
        : state.step > 60
          ? state.step / 60 + t(" Hours", " 小时")
          : state.step + t(state.step === 1 ? " Min" : " Mins", " 分钟");
    setText($("prev-step"), "− " + stepLabel);
    setText($("next-step"), "+ " + stepLabel);
    const ms = instant(),
      minute = Math.floor(ms / M);
    if (force || minute !== lastDisplayMinute) {
      skyDetails();
      lastDisplayMinute = minute;
      const base = E.effective(ms, home(), state.dst),
        homeParts = E.local(ms, home(), state.dst),
        now = Date.now();
      for (const ref of getCards()) {
        // Only defer high-frequency previews. A settled selection always updates every clock.
        ref.pendingTime = !force && !state.live && ref.visible === false;
        if (ref.pendingTime) continue;
        const { c, a, time, ampm, date, relation, offset, meetingEnd } = ref;
        const o = E.effective(ms, c, state.dst),
          p = E.parts(ms + o * M, "UTC");
        // Keep visual and screen reader order in sync when switching clock formats.
        if (zh() && state.format === 12) {
          if (time.previousElementSibling !== ampm) time.before(ampm);
        } else if (time.nextElementSibling !== ampm) time.after(ampm);
        setText(time, clockText(p));
        setText(ampm, state.format === 12 ? meridiem(p) : "");
        setText(
          date,
          state.compact
            ? P.compactDateText(p, E.local(now, c, state.dst).year, zh())
            : dateText(p),
        );
        const fullDate = dateText(p);
        if (date.title !== fullDate) date.title = fullDate;
        if (meetingEnd.hidden !== !lockedShare?.duration)
          meetingEnd.hidden = !lockedShare?.duration;
        if (lockedShare?.duration) {
          const end = E.local(ms + lockedShare.duration * M, c, state.dst);
          meetingEnd.textContent =
            t("Ends ", "结束 ") +
            clockLabel(end) +
            (dayDelta(end, p) ? " · " + dateText(end, true) : "");
        }
        const delta = dayDelta(p, homeParts);
        setText(relation, dayRelation(delta));
        if (relation.hidden !== (delta === 0)) relation.hidden = delta === 0;
        relation.title = relation.hidden
          ? ""
          : delta === -1
            ? t("Yesterday", "昨天")
            : delta === 1
              ? t("Tomorrow", "明天")
              : t(
                  "Calendar date relative to home city",
                  "相对于当前城市的日期",
                );
        if (!relation.hidden)
          relation.setAttribute(
            "aria-label",
            delta === -1 || delta === 1 ? relation.title : dayRelation(delta),
          );
        else relation.removeAttribute("aria-label");
        const abbr = Z.abbreviation(c, ms, state.dst);
        const offsetText =
          (state.offsetMode === "utc"
            ? "UTC"
            : nonGeo(home())
              ? t("Home ", "当前时钟 ")
              : t("Home ", "当前城市 ")) +
          E.offsetLabel(state.offsetMode === "utc" ? o : o - base);
        setText(offset, (abbr ? abbr + " · " : "") + offsetText);
        const nextPeriod = period(p);
        if (a.dataset.period !== nextPeriod) a.dataset.period = nextPeriod;
        syncWork(ref, p);
      }
      if (force || state.live) updateClockChanges();
      $("dock-date").textContent = dateText(homeParts, !state.dockCollapsed);
      $("dock-date").title = dateText(homeParts);
      const p = homeParts,
        selected = clockLabel(p);
      setText($("ruler-selected"), selected);
      setText($("collapsed-time"), selected);
      ruler.setAttribute("aria-valuemin", "0");
      ruler.setAttribute("aria-valuemax", "1439");
      ruler.setAttribute("aria-valuenow", String(p.hour * 60 + p.minute));
      ruler.setAttribute("aria-valuetext", dateText(p) + " " + clockLabel(p));
    }
    const liveLabel = $("live-label");
    setText(
      liveLabel,
      playing()
        ? t("Playing", "播放中")
        : state.live
          ? t("● Live", "● 实时")
          : t("Fixed", "固定"),
    );
    liveLabel.title = playing()
      ? t("Advances one step every second", "每秒前进一个刻度")
      : state.live
        ? t("Live time follows the current clock", "实时跟随当前时间")
        : t("Fixed at the selected time", "固定在选定时间");
    syncPlaybackButton();
    syncTimeOffset(ms);
    if (!lockedShare && !state.dockCollapsed) drawRuler(ms);
    if (lockedShare) renderLockedShare();
  }
  return { syncTimeOffset, updateClockChanges, renderTime };
}
