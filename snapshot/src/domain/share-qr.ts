import type { Share } from "./types";
import { qrFragments } from "./qr-codec";
import { qrcodegen } from "../vendor/qrcodegen";

const { QrCode, QrSegment } = qrcodegen;
type Code = ReturnType<typeof QrCode.encodeText>;
const better = (a: Code, b: Code) => a.size < b.size ||
  (a.size === b.size && a.errorCorrectionLevel.ordinal > b.errorCorrectionLevel.ordinal);

// QR mode selection is based on the actual matrix size and available ECC.
// The fragment is URL-safe. HTTPS scheme/host are case-insensitive, but
// the path must preserve its original case (including /TimeAtlas/).
export function shareQr(url: string): Code {
  const candidates = [QrSegment.makeSegments(url)];
  const m = /^([A-Z]+:\/\/[A-Z0-9.:-]+\/)([^#]*#[QNB])(.+)$/.exec(url);
  const fragment = /^(.*#[QNB])(.+)$/.exec(url);
  if (fragment) candidates.push([
    QrSegment.makeBytes(Array.from(new TextEncoder().encode(fragment[1]!))),
    ...QrSegment.makeSegments(fragment[2]!),
  ]);
  if (m) {
    candidates.push([
      QrSegment.makeAlphanumeric(m[1]!),
      QrSegment.makeBytes(Array.from(new TextEncoder().encode(m[2]!))),
      ...QrSegment.makeSegments(m[3]!),
    ]);
    candidates.push([
      QrSegment.makeAlphanumeric(m[1]!),
      QrSegment.makeBytes(Array.from(new TextEncoder().encode(m[2]! + m[3]!))),
    ]);
  }
  let best: Code | undefined;
  for (const segments of candidates) {
    try {
      const code = QrCode.encodeSegments(segments, QrCode.Ecc.LOW);
      if (!best || better(code, best)) best = code;
    } catch { /* A different representation can still fit. */ }
  }
  if (!best) throw new RangeError("QR code capacity exceeded");
  return best;
}
export function selectShareQr(root: string, fallback: string, value: Share): { url: string; qr: Code } {
  const base = new URL(root);
  base.search = ""; base.hash = "";
  const normal = base.href;
  const upper = base.protocol.toUpperCase() + "//" + base.host.toUpperCase() + base.pathname;
  let urls: string[] = [];
  try {
    const fragments = qrFragments(value);
    // Prefer the normal lowercase URL if its matrix/ECC is just as good.
    urls = fragments.flatMap(fragment => [normal + fragment, upper + fragment]);
  } catch { /* Preserve non-minute legacy instants or unsupported text exactly. */ }
  urls.push(fallback);
  let best: { url: string; qr: Code } | undefined;
  for (const url of new Set(urls)) {
    try {
      const qr = shareQr(url);
      if (!best || better(qr, best.qr) ||
          (qr.size === best.qr.size && qr.errorCorrectionLevel.ordinal === best.qr.errorCorrectionLevel.ordinal && url.length < best.url.length))
        best = { url, qr };
    } catch { /* Try other radices or the existing share protocol. */ }
  }
  if (!best) throw new RangeError("QR code capacity exceeded");
  return best;
}
