import type { Site } from "./types";
export type Region = {
  zone: string;
  west: number;
  east: number;
  north: number;
  south: number;
  rings: Float64Array[];
};
export function contains(region: Region, { lat, lon }: Site) {
  if (
    lon < region.west ||
    lon > region.east ||
    lat < region.south ||
    lat > region.north
  )
    return false;
  let inside = false;
  for (const r of region.rings) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const x = r[i]!,
        y = r[i + 1]!,
        u = r[j]!,
        v = r[j + 1]!;
      if (y > lat !== v > lat && lon < x + ((lat - y) * (u - x)) / (v - y))
        inside = !inside;
    }
  }
  return inside;
}
export function decode(bytes: Uint8Array) {
  let cursor = 3;
  if (bytes[0] !== 84 || bytes[1] !== 90 || bytes[2] !== 49)
    throw Error("Geometry header");
  function read() {
    let n = 0;
    for (let s = 0; s <= 28; s += 7) {
      const b = bytes[cursor++];
      if (b === undefined) break;
      n |= (b & 127) << s;
      if (b < 128 && n >= 0) return n;
    }
    throw Error("Invalid geometry");
  }
  const delta = () => {
    const n = read();
    return (n >>> 1) ^ -(n & 1);
  };
  const scale = read(),
    count = read(),
    regions: Region[] = [],
    names: string[] = [];
  const cells = new Map<number, Region[]>();
  const col = (x: number) => Math.floor((x + 180) / 10),
    row = (y: number) => Math.floor((y + 90) / 10);
  const decoder = new TextDecoder();
  for (let i = 0; i < count; i++) {
    const length = read(),
      zone = decoder.decode(bytes.subarray(cursor, cursor + length));
    cursor += length;
    names.push(zone);
    for (let j = read(); j > 0; j--) {
      const region: Region = {
        zone,
        west: 180,
        east: -180,
        south: 90,
        north: -90,
        rings: [],
      };
      for (let k = read(); k > 0; k--) {
        const n = read();
        if (n < 3 || n > bytes.length / 2) throw Error("Invalid ring");
        let a = 0,
          b = 0;
        const ring = new Float64Array(n * 2);
        for (let q = 0; q < n; q++) {
          a += delta();
          b += delta();
          const x = a / scale,
            y = b / scale;
          ring[q * 2] = x;
          ring[q * 2 + 1] = y;
          region.west = Math.min(region.west, x);
          region.east = Math.max(region.east, x);
          region.south = Math.min(region.south, y);
          region.north = Math.max(region.north, y);
        }
        region.rings.push(ring);
      }
      regions.push(region);
      for (let y = row(region.south); y <= row(region.north); y++)
        for (let x = col(region.west); x <= col(region.east); x++) {
          const key = y * 40 + x;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key)!.push(region);
        }
    }
  }
  if (cursor !== bytes.length) throw Error("Geometry length");
  function hit(p: Site) {
    return (
      cells
        .get(row(p.lat) * 40 + col(p.lon))
        ?.filter((r) => contains(r, p))
        .map((r) => r.zone) ?? []
    );
  }
  return { names, regions, hit };
}
