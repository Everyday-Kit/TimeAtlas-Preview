import { DAY, offset, canonical } from "./engine";
// Cache the stable zones for this UTC day. Re-evaluate transition zones at the exact instant.
export function zoneOffsets(names: string[]) {
  const supported = names.filter((zone) => canonical(zone) !== null);
  const offsets = new Map<string, number>();
  let day = NaN,
    minute = NaN,
    changing: string[] = [],
    revision = 0;
  function update(ms: number) {
    if (ms === minute) return revision;
    minute = ms;
    const key = Math.floor(ms / DAY) * DAY;
    function set(zone: string, value: number) {
      if (offsets.get(zone) !== value) {
        offsets.set(zone, value);
        revision++;
      }
    }
    if (day !== key) {
      day = key;
      changing = [];
      for (const zone of supported) {
        const from = offset(key, zone);
        if (from === offset(key + DAY - 1, zone)) set(zone, from);
        else changing.push(zone);
      }
    }
    for (const zone of changing) set(zone, offset(ms, zone));
    return revision;
  }
  return { offsets, update };
}
