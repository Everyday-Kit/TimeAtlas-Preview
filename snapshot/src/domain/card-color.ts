import { lab, rgb, mix, contrast } from "./sky";
import { cache } from "./astro-cache";
import * as A from "./astronomy";
import * as E from "./engine";
// Preserve the original TimeAtlas light and dark palettes; only the timing
// and OKLab interpolation are continuous.
const lightColors = ["163C60", "F7E9C9", "E4F0FF", "F3E4D8"].map(lab);
const darkColors = ["17233F", "4D402B", "253B50", "503B36"].map(lab);
const white = [255, 255, 255], black = [0, 0, 0];

export function cardInk(bg: number[]) {
  // Pick the stronger polarity, then tint toward the sky if still readable.
  const light = contrast(bg, white) >= contrast(bg, black);
  const edge = light ? white : black;
  const tinted = mix(edge, bg, light ? 0.1 : 0.3).map(Math.round);
  return contrast(bg, tinted) >= 4.5 ? tinted : edge;
}
type Stop = [number, number];
const hour = 3600000;
export interface Cycle {
  rise: number | null;
  set: number | null;
  dawn: number | null;
  dusk: number | null;
}
export function anchors(days: Cycle[]): Stop[] {
  const crossings: Stop[] = [],
    dawn: number[] = [],
    dusk: number[] = [];
  for (const d of days) {
    if (d.rise !== null) crossings.push([d.rise, 1]);
    if (d.set !== null) crossings.push([d.set, 3]);
    if (d.dawn !== null) dawn.push(d.dawn);
    if (d.dusk !== null) dusk.push(d.dusk);
  }
  crossings.sort((a, b) => a[0] - b[0]);
  const out: Stop[] = [];
  for (const [i, [at, k]] of crossings.entries()) {
    const next = crossings[i + 1]?.[0];
    if (!i) out.push([at - hour, k === 1 ? 0 : 2]);
    out.push([at, k]);
    if (next === undefined) {
      out.push([at + hour, k === 1 ? 2 : 0]);
      break;
    }
    if (next <= at) continue;
    const mid = (at + next) / 2;
    if (k === 1) {
      out.push([Math.min(at + hour, mid), 2], [Math.max(mid, next - hour), 2]);
      continue;
    }
    const a = dusk.find((n) => n > at && n < next),
      b = dawn.find((n) => n > at && n < next);
    if (a !== undefined && b !== undefined && a < b) out.push([a, 0], [b, 0]);
    else {
      if (a !== undefined && a < mid) out.push([a, 0]);
      out.push([mid, 0]);
      if (b !== undefined && b > mid) out.push([b, 0]);
    }
  }
  return out;
}
export function sample(stops: Stop[], ms: number, dark = false) {
  const colors = dark ? darkColors : lightColors;
  const i = stops.findIndex(([at]) => at >= ms);
  const [end, b] = stops[i < 0 ? stops.length - 1 : i]!;
  if (i <= 0) return rgb(colors[b]!);
  const [start, a] = stops[i - 1]!;
  return rgb(
    mix(
      colors[a]!,
      colors[b]!,
      end === start ? 1 : (ms - start) / (end - start),
    ),
  );
}
const memo = cache<string, Stop[]>(128);
export function cardColor(ms: number, site: A.ObserverInput, dark = false) {
  const wall = E.local(ms, site, true),
    date = E.inputValue(wall).slice(0, 10);
  if (date < "1900-01-01" || date > "2100-12-31") return undefined;
  const key = [site.zone, site.fixedOffset, site.lat, site.lon, date].join("/");
  const stops = memo(key, () => {
    if (!A.hasPoint(site)) {
      const at = (hour: number) =>
        E.fromWall({ ...wall, hour, minute: 0, second: 0 }, site, true)[0]!;
      return anchors([{ rise: at(6), set: at(18), dawn: at(5), dusk: at(19) }]);
    }
    const today = A.solar(date, site);
    if (today.state === "always-above") return [[ms, 2]];
    if (today.state === "always-below") return [[ms, 0]];
    const days: Cycle[] = [];
    for (const t of [today.start - 1, ms, today.end]) {
      if (!A.valid(t)) continue;
      const d = A.dateKey(t, site.zone);
      if (d < "1900-01-01" || d > "2100-12-31") continue;
      const ev = A.solar(d, site),
        tw = A.nautical(d, site);
      days.push({ rise: ev.rise, set: ev.set, dawn: tw.rise, dusk: tw.set });
    }
    return anchors(days);
  });
  return stops.length ? sample(stops, ms, dark) : undefined;
}
