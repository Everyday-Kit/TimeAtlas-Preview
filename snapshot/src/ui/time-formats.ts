import type { Ports } from "./ports";
import * as E from "../domain/engine";
import type { Wall } from "../domain/types";
import { t, zh } from "./dom";
import * as P from "../domain/preferences";
export function createTimeFormats(state: Ports["state"]) {
  const locale = () => (zh() ? "zh-CN" : "en-US");
  const pad = (n: number) => String(n).padStart(2, "0");
  function clockText(p: Wall) {
    return (
      pad(state.format === 12 ? p.hour % 12 || 12 : p.hour) +
      ":" +
      pad(p.minute)
    );
  }
  function meridiem(p: Wall) {
    return p.hour < 12 ? t("AM", "上午") : t("PM", "下午");
  }
  function clockLabel(p: Wall) {
    return P.clockLabel(
      clockText(p),
      state.format === 12 ? meridiem(p) : "",
      zh(),
    );
  }
  function dateText(p: Wall, short = false) {
    return P.dateText(p, zh(), short);
  }
  function dayDelta(p: Wall, base: Wall) {
    return Math.round(
      (E.utc({ year: p.year, month: p.month, day: p.day }) -
        E.utc({ year: base.year, month: base.month, day: base.day })) /
        E.DAY,
    );
  }
  return { locale, pad, clockText, meridiem, clockLabel, dateText, dayDelta };
}
