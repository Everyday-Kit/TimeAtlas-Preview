import { MIN } from "../domain/engine";
import type { State } from "../domain/types";
export const firstInstant = Date.UTC(1899, 11, 30);
export const lastInstant = Date.UTC(2101, 0, 2);
export const clampTime = (ms: number) =>
  Math.max(firstInstant, Math.min(lastInstant, ms));
export const validInstant = (ms: unknown): ms is number =>
  typeof ms === "number" &&
  Number.isFinite(ms) &&
  ms >= firstInstant &&
  ms <= lastInstant;

export function createTimeController(
  state: Pick<State, "instant" | "live" | "step">,
  locked: boolean,
  instant: () => number,
  persist: () => void,
  update: (settled?: boolean) => void,
  paused: () => void,
) {
  let frame: number | null = null;
  function stop() {
    if (frame === null) return;
    cancelAnimationFrame(frame);
    frame = null;
    persist();
    paused();
  }
  function preview(ms: number) {
    if (locked || !Number.isFinite(ms)) return;
    state.instant = clampTime(ms);
    state.live = false;
    update(false);
  }
  function select(ms: number, save = true) {
    if (locked || !validInstant(ms)) return;
    stop();
    state.instant = ms;
    state.live = false;
    if (save) persist();
    update();
  }
  function now() {
    if (locked) return;
    stop();
    state.live = true;
    state.instant = Date.now();
    persist();
    update();
  }
  function play() {
    if (locked || document.hidden || frame !== null) return;
    let previous = performance.now(),
      position = instant();
    state.instant = position;
    state.live = false;
    function advance(ts: number) {
      if (frame === null) return;
      if (document.hidden) return stop();
      position += (Math.max(0, ts - previous) * state.step * MIN) / 1000;
      previous = ts;
      preview(Math.round(position));
      if (position >= lastInstant) {
        stop();
        update();
      } else if (frame !== null) frame = requestAnimationFrame(advance);
    }
    frame = requestAnimationFrame(advance);
    persist();
    update();
  }
  return { preview, select, now, play, stop, playing: () => frame !== null };
}
