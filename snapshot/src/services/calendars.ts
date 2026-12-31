import { expandCalendar } from "./calendar-wire.mjs";
import type { Dataset } from "../domain/calendar";
const requests = new Map<string, Promise<unknown>>(),
  loaded = new Map<string, Dataset | null>();
function get<T>(key: string): Promise<T> {
  if (!requests.has(key))
    requests.set(
      key,
      fetch("./holidays/" + key + ".json?v=" + import.meta.env.VITE_VERSION)
        .then((r) => {
          if (!r.ok) throw Error(key);
          return r.json();
        })
        .catch((e) => {
          requests.delete(key);
          throw e;
        }),
    );
  return requests.get(key) as Promise<T>;
}
export const calendarData = (id: string) => loaded.get(id);
export async function loadCalendars(ids: string[]) {
  const needed = ids.filter((id) => !loaded.get(id));
  if (!needed.length) return false;
  const index = await get<Record<string, string | [string, string]>>(
    "index",
  ).catch(() => null);
  await Promise.all(
    needed.map(async (id) => {
      const area = index?.[id];
      try {
        const value = Array.isArray(area)
          ? expandCalendar(
              (await get<Record<string, unknown>>(area[0]))[area[1]],
            )
          : area
            ? await get<Dataset>(area)
            : null;
        const expected = Array.isArray(area) ? area[1] : area;
        if (
          value &&
          ("packed" in value ||
            value.labelVersion !== 2 ||
            value.area !== expected)
        )
          throw Error("Incompatible holiday data");
        loaded.set(id, value ?? null);
      } catch {
        loaded.set(id, null);
      }
    }),
  );
  return true;
}
