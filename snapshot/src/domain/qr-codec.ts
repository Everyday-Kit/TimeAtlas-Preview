import type { Share } from "./types";
import { validateShare } from "./meeting";
import { numericClockId, clockFromNumeric } from "../data/share-codes";

// Q, N and B are immutable version-1 fragment markers. All carry the same
// self-delimiting bitstream as a radix-43, radix-10 or URL-safe radix-64 integer.
// A leading 1 bit preserves the exact bit length without padding or a length field.
const alphabets = {
  Q: "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ$*+-./:",
  N: "0123456789",
  B: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_",
} as const;
export type QrRadix = keyof typeof alphabets;
const epoch = Date.UTC(1899, 11, 30);
const minute = 60000;
const durations = [15, 30, 60, 120, 45, 90, 180];
const utf8 = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

class Bits {
  value = 1n;
  put(n: number, width: number) {
    if (!Number.isSafeInteger(n) || n < 0 || n >= 2 ** width) throw Error("Bit field overflow");
    this.value = (this.value << BigInt(width)) | BigInt(n);
  }
  uint(n: number) {
    if (!Number.isSafeInteger(n) || n < 0 || n > 0xffffffff) throw Error("Invalid integer");
    while (n >= 128) { this.put(n % 128 + 128, 8); n = Math.floor(n / 128); }
    this.put(n, 8);
  }
  id(n: number) {
    if (n < 8) this.put(n, 4);             // 0xxx
    else if (n < 24) this.put(32 + n - 8, 6); // 10xxxx
    else if (n < 279) this.put(768 + n - 24, 10); // 11xxxxxxxx
    else { this.put(1023, 10); this.uint(n - 279); }
  }
  text(value: string) {
    const bytes = utf8.encode(value);
    if (decoder.decode(bytes) !== value) throw Error("Invalid Unicode");
    this.uint(bytes.length);
    for (const b of bytes) this.put(b, 8);
  }
}
class ReadBits {
  private offset = 0;
  private readonly bits: string;
  constructor(value: bigint) {
    if (value <= 1n) throw Error("Empty QR payload");
    this.bits = value.toString(2).slice(1);
  }
  get(width: number): number {
    const end = this.offset + width;
    if (end > this.bits.length) throw Error("Truncated QR payload");
    const n = parseInt(this.bits.slice(this.offset, end), 2);
    this.offset = end;
    return n;
  }
  uint(): number {
    let n = 0;
    for (let i = 0; i < 5; i++) {
      const b = this.get(8);
      n += (b & 127) * 2 ** (7 * i);
      if (b < 128) {
        if ((i > 0 && b === 0) || n > 0xffffffff) throw Error("Noncanonical integer");
        return n;
      }
    }
    throw Error("Invalid variable integer");
  }
  id(): number {
    if (this.get(1) === 0) return this.get(3);
    if (this.get(1) === 0) return 8 + this.get(4);
    const n = this.get(8);
    return n < 255 ? 24 + n : 279 + this.uint();
  }
  text(max: number): string {
    const n = this.uint();
    if (n > max) throw Error("Oversize text");
    return decoder.decode(Uint8Array.from({ length: n }, () => this.get(8)));
  }
  end() {
    if (this.offset !== this.bits.length) throw Error("Trailing QR payload");
  }
}
function radix(value: bigint, alphabet: string): string {
  const base = BigInt(alphabet.length);
  let s = "";
  do { s = alphabet[Number(value % base)]! + s; value /= base; } while (value);
  return s;
}
function fromRadix(s: string, alphabet: string): bigint {
  if (!s || s.length > 16000 || s[0] === alphabet[0]) throw Error("Invalid QR encoding");
  const base = BigInt(alphabet.length);
  let n = 0n;
  for (const c of s) {
    const d = alphabet.indexOf(c);
    if (d < 0) throw Error("Invalid QR digit");
    n = n * base + BigInt(d);
  }
  return n;
}
// QR always represents a fixed time. Counts 1–7 and common durations are 3 bits.
// Extended values use unsigned varints; the timestamp is an exact 27-bit minute.
function pack(value: Share): bigint {
  const v = validateShare(value, id => { try { numericClockId(id); return true; } catch { return false; } });
  if (v.instant === undefined || v.instant % minute !== 0) throw Error("QR requires a fixed minute");
  const w = new Bits(), ids = [v.home, ...v.others];
  const flags = (v.format === 12 ? 1 : 0) | (v.dst ? 0 : 2) |
    (v.duration !== undefined ? 4 : 0) | (v.title ? 8 : 0) | (v.description ? 16 : 0);
  w.put(flags, 5);
  w.put(Math.min(ids.length - 1, 7), 3);
  if (ids.length >= 8) w.uint(ids.length - 8);
  for (const id of ids) w.id(numericClockId(id));
  w.put((v.instant - epoch) / minute, 27);
  if (v.duration !== undefined) {
    const d = durations.indexOf(v.duration);
    w.put(d < 0 ? 7 : d, 3);
    if (d < 0) w.put(v.duration - 1, 10);
  }
  if (ids.includes("browser-local")) w.text(v.localZone!);
  if (v.title) w.text(v.title);
  if (v.description) w.text(v.description);
  return w.value;
}
export function qrFragments(value: Share): string[] {
  const packed = pack(value);
  return (Object.keys(alphabets) as QrRadix[]).map(k => "#" + k + radix(packed, alphabets[k]));
}
export function qrShareParam(hash: string): string | null {
  return /^#[QNB]/.test(hash) ? hash.slice(1) : null;
}
export function decodeQrShare(param: string, hasCity: (id: string) => boolean) {
  const marker = param[0] as QrRadix;
  if (!Object.hasOwn(alphabets, marker)) throw Error("Unknown QR version");
  const r = new ReadBits(fromRadix(param.slice(1), alphabets[marker]));
  const flags = r.get(5), countCode = r.get(3);
  const count = countCode < 7 ? countCode + 1 : 8 + r.uint();
  if (count > 501) throw Error("Too many clocks");
  const [home, ...others] = Array.from({ length: count }, () => clockFromNumeric(r.id()));
  const instant = epoch + r.get(27) * minute;
  let duration: number | undefined;
  if (flags & 4) {
    const d = r.get(3);
    duration = d === 7 ? r.get(10) + 1 : durations[d]!;
  }
  const localZone = [home, ...others].includes("browser-local") ? r.text(400) : undefined;
  const title = flags & 8 ? r.text(320) : undefined;
  const description = flags & 16 ? r.text(960) : undefined;
  r.end();
  return validateShare({ home, others, instant, dst: !(flags & 2), format: flags & 1 ? 12 : 24,
    ...(duration !== undefined ? { duration } : {}),
    ...(localZone !== undefined ? { localZone } : {}),
    ...(title !== undefined ? { title } : {}),
    ...(description !== undefined ? { description } : {}),
  }, hasCity);
}
