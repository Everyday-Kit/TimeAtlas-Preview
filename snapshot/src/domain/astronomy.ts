// Astronomy Engine 2.1.19 is a deferred, unmodified browser UMD.
import { cache } from "./astro-cache";
import type { Site, Zone, Bounds, Degrees, UTCMillis } from "./types";
type Time = Date | { date: Date };
type Observer = { latitude: number; longitude: number; height: number };
type Vector = { x: number; y: number; z: number; t: Time };
type Rotation = { rot: number[][] };
interface Ephemeris {
  Seasons(
    year: number,
  ): Record<
    "mar_equinox" | "jun_solstice" | "sep_equinox" | "dec_solstice",
    { date: Date }
  >;
  GeoVector(body: string, time: Time, aberration: boolean): Vector;
  Rotation_EQJ_EQD(time: Time): Rotation;
  RotateVector(rotation: Rotation, vector: Vector): Vector;
  EquatorFromVector(vector: Vector): { ra: number; dec: number };
  SiderealTime(time: Time): number;
  Observer: new (lat: number, lon: number, elevation: number) => Observer;
  Equator(
    body: string,
    time: Time,
    o: Observer,
    ofDate: boolean,
    aberration: boolean,
  ): { ra: number; dec: number };
  Horizon(
    time: Time,
    o: Observer,
    ra: number,
    dec: number,
  ): { altitude: number; azimuth: number };
  Refraction(mode: string, alt: number): number;
  MakeTime(date: Date): Time;
  MoonPhase(time: Time): number;
  Illumination(body: string, time: Time): { phase_fraction: number };
  SearchAltitude(
    body: string,
    o: Observer,
    dir: number,
    from: Date,
    days: number,
    alt: number,
  ): { date: Date } | null;
  SearchHourAngle(
    body: string,
    o: Observer,
    hour: number,
    from: Date,
  ): { time: { date: Date } };
  SearchRiseSet(
    body: string,
    o: Observer,
    dir: number,
    from: Date,
    days: number,
  ): { date: Date } | null;
}
declare global {
  var Astronomy: Ephemeris;
}
export type ObserverInput = Partial<Site> & Zone;
export type Location = Site & Zone;
export interface Phase {
  angle: Degrees;
  light: number;
  index: number;
}
export interface Horizontal {
  alt: Degrees;
  az: Degrees;
  apparent: Degrees;
}
export interface Position {
  sun: Horizontal;
  moon: Horizontal;
  limb: Degrees;
  motion: number;
}
interface Crossings {
  rise: number | null;
  set: number | null;
}
export interface Solar extends Crossings, Bounds {
  state: string;
  intervals: [number, number][];
  twilight: [number, number][];
  duration: number;
  dawn: number | null;
  dusk: number | null;
  civil: string;
  noon: number | null;
}
export interface Series extends Bounds {
  samples: {
    at: UTCMillis;
    sun: Degrees;
    moon: Degrees;
    sunAz: Degrees;
    moonAz: Degrees;
  }[];
}
const model = "AE-2.1.19",
  day = 86400000,
  rad = Math.PI / 180;
const utcDate = (ms: number) => new Date(ms);
function valid(ms: number) {
  return (
    Number.isFinite(ms) &&
    ms >= Date.UTC(1899, 11, 30) &&
    ms < Date.UTC(2101, 0, 3)
  );
}
function check(ms: number) {
  if (!valid(ms)) throw RangeError("Outside 1900–2100");
}
function hasPoint(c: ObserverInput): c is Location {
  if (c.lat === undefined || c.lon === undefined) return false;
  return (
    Number.isFinite(c?.lat) &&
    Math.abs(c.lat) <= 90 &&
    Number.isFinite(c?.lon) &&
    Math.abs(c.lon) <= 180
  );
}
function observer(c: Location) {
  if (!hasPoint(c)) throw RangeError("Invalid observer");
  return new globalThis.Astronomy.Observer(c.lat, c.lon, 0);
}
const dates = cache<string, Intl.DateTimeFormat>(128),
  midnights = cache<string, number>(512),
  events = cache<string, Solar>(256),
  lunarEvents = cache<string, Crossings>(256),
  phases = cache<number, Phase>(180),
  positions = cache<string, Position>(512),
  altitudeDays = cache<string, Series>(16);
function dateKey(ms: number, zone: string) {
  const fmt = dates(
    zone,
    () =>
      new Intl.DateTimeFormat("en-CA", {
        timeZone: zone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }),
  );
  const parts: Record<string, string> = {};
  for (const { type, value } of fmt.formatToParts(ms)) parts[type] = value;
  return [parts.year, parts.month, parts.day].join("-");
}
function bounds(date: string, zone: string) {
  const t = Date.parse(date + "T00:00:00Z");
  if (
    !Number.isFinite(t) ||
    utcDate(t).toISOString().slice(0, 10) !== date ||
    date < "1900-01-01" ||
    date > "2100-12-31"
  )
    throw RangeError("Invalid date");
  // Locate local date boundaries even when midnight itself is skipped.
  function first(target: string) {
    return midnights(zone + "/" + target, () => {
      let lo = t - 2 * day,
        hi = t + 3 * day;
      while (hi - lo > 1) {
        const mid = Math.floor((hi + lo) / 2);
        if (dateKey(mid, zone) < target) lo = mid;
        else hi = mid;
      }
      return hi;
    });
  }
  const start = first(date),
    end = first(
      utcDate(t + day)
        .toISOString()
        .slice(0, 10),
    );
  if (start >= end) throw RangeError("Skipped local date");
  return { start, end };
}
function horizontal(body: string, time: Time, o: Observer) {
  const eq = globalThis.Astronomy.Equator(body, time, o, true, true);
  const h = globalThis.Astronomy.Horizon(time, o, eq.ra, eq.dec);
  return {
    alt: h.altitude,
    az: h.azimuth,
    apparent:
      h.altitude + globalThis.Astronomy.Refraction("normal", h.altitude),
  };
}
function phase(ms: number) {
  check(ms);
  return phases(ms, () => {
    const time = globalThis.Astronomy.MakeTime(utcDate(ms)),
      angle = globalThis.Astronomy.MoonPhase(time),
      light = globalThis.Astronomy.Illumination("Moon", time).phase_fraction;
    return { angle, light, index: Math.floor((angle + 22.5) / 45) % 8 };
  });
}
function position(ms: number, c: Location) {
  check(ms);
  return positions([model, ms, c.lat, c.lon].join("/"), () => {
    const o = observer(c),
      time = globalThis.Astronomy.MakeTime(utcDate(ms));
    const sun = horizontal("Sun", time, o),
      moon = horizontal("Moon", time, o);
    const d = (sun.az - moon.az) * rad,
      s = sun.alt * rad,
      m = moon.alt * rad;
    // Project the solar direction on the Moon's local tangent plane, SVG y points down.
    const right = Math.cos(s) * Math.sin(d),
      up = Math.sin(s) * Math.cos(m) - Math.cos(s) * Math.sin(m) * Math.cos(d);
    const limb = Math.atan2(-up, right) / rad;
    // Positive before upper transit. Vanishes continuously at both transits.
    const motion = Math.sin(sun.az * rad) * Math.cos(c.lat * rad);
    return { sun, moon, limb, motion };
  });
}
function solar(date: string, c: Location) {
  const key = [model, c.zone, c.lat, c.lon, date].join("/");
  return events(key, () => {
    const { start, end } = bounds(date, c.zone),
      o = observer(c);
    function crossings(alt: number) {
      const list = [];
      for (const dir of [1, -1]) {
        let from = start - 1000;
        while (from < end) {
          const hit = globalThis.Astronomy.SearchAltitude(
            "Sun",
            o,
            dir,
            utcDate(from),
            (end - from) / day,
            alt,
          );
          if (!hit || +hit.date >= end) break;
          if (+hit.date >= start) list.push({ at: +hit.date, dir });
          from = +hit.date + 1000;
        }
      }
      list.sort((a, b) => a.at - b.at);
      const above = horizontal("Sun", utcDate(start), o).alt >= alt;
      const state = list.length
        ? "crossing"
        : above
          ? "always-above"
          : "always-below";
      const intervals: [number, number][] = [];
      let lit = above,
        last = start,
        duration = 0;
      for (const { at, dir } of list) {
        if (lit) {
          duration += at - last;
          intervals.push([last, at]);
        }
        last = at;
        lit = dir > 0;
      }
      if (lit) {
        duration += end - last;
        intervals.push([last, end]);
      }
      return {
        state,
        intervals,
        duration,
        rise: list.find((e) => e.dir > 0)?.at ?? null,
        set: list.find((e) => e.dir < 0)?.at ?? null,
      };
    }
    const horizon = crossings(-0.833),
      civil = crossings(-6);
    const transit = +globalThis.Astronomy.SearchHourAngle(
      "Sun",
      o,
      0,
      utcDate(start),
    ).time.date;
    return {
      start,
      end,
      ...horizon,
      twilight: civil.intervals,
      dawn: civil.rise,
      dusk: civil.set,
      civil: civil.state,
      noon: transit < end ? transit : null,
    };
  });
}
function lunar(date: string, c: Location) {
  const key = [model, c.zone, c.lat, c.lon, date].join("/");
  return lunarEvents(key, () => {
    const { start, end } = bounds(date, c.zone),
      o = observer(c);
    const result: Crossings = { rise: null, set: null };
    // SearchRiseSet accounts for refraction, the apparent lunar radius
    // and topocentric position. Restrict results to this local civil day.
    for (const [dir, name] of [
      [1, "rise"],
      [-1, "set"],
    ] as const) {
      const hit = globalThis.Astronomy.SearchRiseSet(
        "Moon",
        o,
        dir,
        utcDate(start),
        (end - start) / day,
      );
      if (hit && +hit.date >= start && +hit.date < end)
        result[name] = +hit.date;
    }
    return result;
  });
}
// Sample the real civil day independently of the live-position cache.
// UTC spacing is uniform, including skipped/repeated local hours.
function altitudeSeries(date: string, c: Location) {
  const key = [model, c.zone, c.lat, c.lon, date].join("/");
  return altitudeDays(key, () => {
    const { start, end } = bounds(date, c.zone),
      o = observer(c),
      samples = [];
    function sample(at: number) {
      const time = globalThis.Astronomy.MakeTime(utcDate(at));
      const sun = horizontal("Sun", time, o),
        moon = horizontal("Moon", time, o);
      return {
        at,
        sun: sun.alt,
        moon: moon.alt,
        sunAz: sun.az,
        moonAz: moon.az,
      };
    }
    for (let at = start; at < end; at += 300000) samples.push(sample(at));
    samples.push(sample(end));
    return { start, end, samples };
  });
}
export {
  model,
  hasPoint,
  dateKey,
  bounds,
  position,
  phase,
  solar,
  lunar,
  altitudeSeries,
  valid,
};
export { clear } from "./astro-cache";

// Apparent geocentric equatorial coordinates of date. Right ascension and
// Greenwich apparent sidereal time are both in hours.
const sunPoints = cache<number, Readonly<Site>>(32);
export function subsolar(ms: UTCMillis) {
  check(ms);
  return sunPoints(ms, () => {
    const a = globalThis.Astronomy,
      time = a.MakeTime(utcDate(ms));
    const eq = a.EquatorFromVector(
      a.RotateVector(a.Rotation_EQJ_EQD(time), a.GeoVector("Sun", time, true)),
    );
    return Object.freeze({
      lat: eq.dec,
      lon: (((eq.ra - a.SiderealTime(time)) * 15 + 540) % 360) - 180,
    });
  });
}
export function sunElevation(point: Site, sun: Site) {
  const phi = point.lat * rad,
    dec = sun.lat * rad;
  const dot =
    Math.sin(phi) * Math.sin(dec) +
    Math.cos(phi) * Math.cos(dec) * Math.cos((point.lon - sun.lon) * rad);
  return Math.asin(Math.max(-1, Math.min(1, dot))) / rad;
}
