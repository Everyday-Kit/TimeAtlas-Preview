import * as E from "../domain/engine";
import type { Zone } from "./types";
/* Upcoming IANA timezone offset changes, with minute-resolution transition search. */

const M = E.MIN,
  H = 60 * M;
function nextChange(
  ms: number,
  city: Zone,
  horizonDays = 14,
  offsetAt = (t: number) => E.offset(t, city.zone),
) {
  if (Number.isInteger(city.fixedOffset)) return null;
  const from = Math.floor(ms / M) * M,
    end = from + horizonDays * E.DAY,
    initial = offsetAt(from);
  let left = from;
  for (
    let right = Math.min(from + 6 * H, end);
    right > left;
    right = Math.min(right + 6 * H, end)
  ) {
    const after = offsetAt(right);
    if (after !== initial) {
      let lo = left / M,
        hi = right / M;
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        if (offsetAt(mid * M) === initial) lo = mid;
        else hi = mid;
      }
      const at = hi * M,
        next = offsetAt(at);
      return { at, from: initial, to: next, delta: next - initial };
    }
    left = right;
  }
  return null;
}
function countdown(change: ReturnType<typeof nextChange>, now: number) {
  if (!change || change.at <= now) return null;
  const minutes = Math.ceil((change.at - now) / M);
  return minutes >= 1440
    ? { value: Math.ceil(minutes / 1440), unit: "day" }
    : minutes >= 60
      ? { value: Math.ceil(minutes / 60), unit: "hour" }
      : { value: minutes, unit: "minute" };
}
export { nextChange, countdown };
