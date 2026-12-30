import { solar, type Location, type Solar } from "./astronomy";
import { DAY, offset } from "./engine";
export type Day = Solar & {
  date: string;
  change: number | null;
  jump: boolean;
};
export type YearData = (Day | null)[];
export type AnnualJob = { id: number; site: Location; year: number };
export function calendar(year: number) {
  if (!Number.isInteger(year) || year < 1900 || year > 2100)
    throw RangeError("Year");
  const start = Date.UTC(year, 0, 1);
  return Array.from(
    { length: (Date.UTC(year + 1, 0, 1) - start) / DAY },
    (_, i) => new Date(start + i * DAY).toISOString().slice(0, 10),
  );
}
function validDay(date: string, site: Location) {
  try {
    return solar(date, site);
  } catch (e) {
    if (e instanceof RangeError && e.message === "Skipped local date")
      return null;
    throw e;
  }
}
// Batch boundaries do not break the previous-valid-day comparison.
export function* annual({ site, year }: AnnualJob, step = 14) {
  const dates = calendar(year);
  let prev: Solar | null = null;
  for (let n = 0; year > 1900 && !prev && n < 3; n++)
    prev = validDay(
      new Date(Date.UTC(year, 0, -n)).toISOString().slice(0, 10),
      site,
    );
  let batch: YearData = [];
  for (const date of dates) {
    const d = validDay(date, site);
    if (d) {
      const jump =
        d.end - d.start !== DAY ||
        offset(d.start - 1, site.zone) !== offset(d.end - 1, site.zone);
      batch.push({
        ...d,
        date,
        jump,
        change: prev ? d.duration - prev.duration : null,
      });
      prev = d;
    } else batch.push(null);
    if (batch.length === step) {
      yield batch;
      batch = [];
    }
  }
  if (batch.length) yield batch;
}
