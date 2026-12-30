import { altitudeSeries, dateKey, position, type Location } from "./astronomy";
import { cache } from "./astro-cache";
export type Body = "sun" | "moon";
export type Point = {
  x: number;
  y: number;
  at: number;
  alt: number;
  az: number;
};
export function polar(alt: number, az: number, at: number): Point | null {
  if (alt < 0) return null;
  const r = ((90 - alt) / 90) * 126,
    a = (az * Math.PI) / 180;
  return { x: 150 + r * Math.sin(a), y: 150 - r * Math.cos(a), at, alt, az };
}
export function seasons(year: number, zone: string) {
  const s = globalThis.Astronomy.Seasons(year);
  return [s.mar_equinox, s.jun_solstice, s.sep_equinox, s.dec_solstice].map(
    (t) => dateKey(+t.date, zone),
  );
}
const paths = cache<string, Point[][]>(32);
export function arcs(day: string, site: Location, body: Body) {
  return paths([day, site.lat, site.lon, site.zone, body].join("/"), () => {
    const series = altitudeSeries(day, site);
    const values = series.samples.map((s) => ({
      at: s.at,
      alt: s[body],
      az: body === "sun" ? s.sunAz : s.moonAz,
    }));
    const exact = (at: number) => ({ at, ...position(at, site)[body] });
    // Include refined extrema even if the visible interval is shorter than a sample.
    const extremes = [];
    for (let i = 1; i < values.length - 1; i++) {
      const l = values[i - 1]!,
        m = values[i]!,
        r = values[i + 1]!;
      const sign =
        m.alt >= l.alt && m.alt >= r.alt
          ? 1
          : m.alt <= l.alt && m.alt <= r.alt
            ? -1
            : 0;
      if (!sign) continue;
      let a = l.at,
        b = r.at;
      while (b - a > 1000) {
        const d = Math.floor((b - a) / 3);
        if (sign * exact(a + d).alt < sign * exact(b - d).alt) a += d;
        else b -= d;
      }
      extremes.push(exact(Math.round((a + b) / 2)));
    }
    values.push(...extremes);
    values.sort((a, b) => a.at - b.at);
    const result: Point[][] = [];
    let arc: Point[] = [];
    for (let i = 0; i < values.length; i++) {
      const v = values[i]!,
        prev = values[i - 1];
      if (prev && prev.alt < 0 !== v.alt < 0) {
        let lo = prev.at,
          hi = v.at;
        while (hi - lo > 1) {
          const mid = Math.floor((lo + hi) / 2);
          if (exact(mid).alt < 0 === prev.alt < 0) lo = mid;
          else hi = mid;
        }
        const hit = exact(prev.alt < 0 ? hi : lo);
        arc.push(polar(0, hit.az, hit.at)!);
        if (v.alt < 0) {
          result.push(arc);
          arc = [];
        }
      }
      const p = polar(v.alt, v.az, v.at);
      if (p) arc.push(p);
    }
    if (arc.length) result.push(arc);
    return result;
  });
}
// Interpolate along actual segments. At a crossing prefer the branch nearest the current preview.
export function nearest(lines: Point[][], x: number, y: number, prior: number) {
  let best = Infinity,
    at = prior;
  for (const line of lines)
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1]!,
        b = line[i]!,
        dx = b.x - a.x,
        dy = b.y - a.y;
      const f = Math.max(
        0,
        Math.min(
          1,
          ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1),
        ),
      );
      const d = Math.hypot(x - a.x - f * dx, y - a.y - f * dy),
        t = Math.round(a.at + f * (b.at - a.at));
      if (
        d < best - 0.25 ||
        (Math.abs(d - best) <= 0.25 &&
          Math.abs(t - prior) < Math.abs(at - prior))
      ) {
        best = d;
        at = t;
      }
    }
  return at;
}
