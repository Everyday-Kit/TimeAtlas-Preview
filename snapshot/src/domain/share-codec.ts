import { type Share } from "./types";
import { validateShare } from "./meeting";
import { shareCode, clockId } from "../data/share-codes";

const MIN = 60000;
const MAX_LENGTH = 16000;
// v1: 1.CITY-CITY[.minute36[.duration36[.flags[.zone[.title[.description]]]]]]
// Empty interior slots are significant. Trailing empty fields are omitted.
// Flags: bit 0 = 12-hour clock; bit 1 = DST disabled. Text fields use UTF-8 Base64URL.
function number36(value: string, signed = false): number {
  if (!(signed ? /^-?(?:0|[1-9a-z][0-9a-z]*)$/ : /^(?:0|[1-9a-z][0-9a-z]*)$/).test(value)) throw Error("Invalid share number");
  const n = parseInt(value, 36);
  if (!Number.isSafeInteger(n) || n.toString(36) !== value) throw Error("Invalid share number");
  return n;
}
function encodeText(value: string | undefined): string {
  if (!value) return "";
  return btoa(Array.from(new TextEncoder().encode(value), b => String.fromCharCode(b)).join(""))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function decodeText(value: string): string {
  if (!value) return "";
  if (!/^[A-Za-z0-9_-]+$/.test(value) || value.length % 4 === 1) throw Error("Invalid share text");
  const bytes = Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  if (encodeText(text) !== value) throw Error("Noncanonical share text");
  return text;
}
export function encodeShare(value: Share): string {
  const flags = (value.format === 12 ? 1 : 0) | (value.dst ? 0 : 2);
  const fields = [
    "1", [value.home, ...value.others].map(shareCode).join("-"),
    value.instant === undefined ? "" : Math.floor(value.instant / MIN).toString(36),
    value.duration === undefined ? "" : value.duration.toString(36),
    flags ? String(flags) : "",
    encodeText(value.localZone), encodeText(value.title), encodeText(value.description),
  ];
  while (fields.at(-1) === "") fields.pop();
  const result = fields.join(".");
  if (result.length > MAX_LENGTH) throw Error("Share too large");
  return result;
}
export function decodeShare(value: string, hasCity: (id: string) => boolean) {
  if (value.length > MAX_LENGTH) throw Error("Share too large");
  const [version, cities, minute = "", duration = "", flags = "", zone = "", title = "", description = "", ...rest] = value.split(".");
  if (version !== "1" || !cities || rest.length) throw Error("Invalid share version or structure");
  const codes = cities.split("-");
  if (codes.length > 501) throw Error("Too many clocks");
  const [home, ...others] = codes.map(clockId);
  const f = flags ? number36(flags) : 0;
  if (f > 3) throw Error("Unknown share flags");
  if (zone && ![home, ...others].includes("browser-local")) throw Error("Unexpected local zone");
  return validateShare({
    home, others, format: f & 1 ? 12 : 24, dst: !(f & 2),
    ...(minute ? { instant: number36(minute, true) * MIN } : {}),
    ...(duration ? { duration: number36(duration) } : {}),
    ...(zone ? { localZone: decodeText(zone) } : {}),
    ...(title ? { title: decodeText(title) } : {}),
    ...(description ? { description: decodeText(description) } : {}),
  }, hasCity);
}
