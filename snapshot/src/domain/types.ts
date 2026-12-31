export type UTCMillis = number;
export type Minutes = number;
export type Degrees = number;
export interface Site {
  lat: Degrees;
  lon: Degrees;
}
export interface CalendarDate {
  year: number;
  month: number;
  day: number;
}
export interface Wall extends CalendarDate {
  hour: number;
  minute: number;
  second?: number;
}
export interface Zone {
  zone: string;
  standard?: Minutes;
  fixedOffset?: Minutes;
}
interface Label extends Zone {
  id: string;
  en: string;
  zh: string;
  landmark: string;
  landmarkZh?: string;
  alias?: string;
  path?: string;
  bundle?: string;
  lat?: Degrees;
  lon?: Degrees;
  normal?: string;
  daylight?: string;
  region?: string;
  regionZh?: string;
}
export interface City extends Label, Site {
  type: "city";
  lat: number;
  lon: number;
  bundle: string;
}
export interface Local extends Label {
  type: "browser";
  path: string;
}
export interface Regional extends Label {
  type: "zone";
  standard: number;
  normal: string;
  daylight: string;
  artFamily: string;
  artVariant: string;
}
export interface Fixed extends Label {
  type: "fixed";
  fixedOffset: number;
  standard: number;
}
export type Clock = City | Regional | Fixed | Local;
export interface Profile {
  note: string;
  contacts: string[];
  start: Minutes;
  end: Minutes;
  contactStart: Minutes;
  contactEnd: Minutes;
  days: number[];
}
export interface Config {
  home: string;
  homeMode: "manual" | "location" | "browser";
  others: string[];
  step: Minutes;
  format: 12 | 24;
  dst: boolean;
  offsetMode: "home" | "utc";
  compact: boolean;
  minimalCards?: boolean;
  dockCollapsed: boolean;
  showWork: boolean;
  showDst: boolean;
  showSolar: boolean;
  showPhase: boolean;
  animateSky: boolean;
  profiles: Record<string, Profile>;
  typography: string;
}
export interface Group {
  id: string;
  name: string;
  config: Config;
}
export interface Groups {
  calendars?: import("./calendar").Calendars;
  calendarVersion?: 1;
  groups: Group[];
  activeGroup: string;
}
export interface State extends Config, Groups {
  instant: UTCMillis;
  live: boolean;
  visualDefaultsVersion?: number;
  compactDefaultVersion?: number;
}
export type HasCity = (id: string) => boolean;
export interface Bounds {
  start: UTCMillis;
  end: UTCMillis;
}
export interface Metadata {
  title?: string;
  description?: string;
}
export interface Share extends Metadata {
  home: string;
  others: string[];
  dst: boolean;
  format: 12 | 24;
  localZone?: string;
  instant?: number;
  duration?: number;
}
export function plain(o: unknown): o is Record<string, unknown> {
  return !!o && typeof o === "object" && !Array.isArray(o);
}
export function integer(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n);
}

export type ReadView<T> = { readonly [K in keyof T]: ReadView<T[K]> };
