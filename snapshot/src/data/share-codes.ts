// Public v1 identifiers are immutable: append new codes, never rename or reuse old ones.
// Codes are TimeAtlas identifiers, not a promise of IATA airport semantics.
// Regional clocks have distinct R-prefixed codes; fixed offsets are UP/UM + HHMM.
// Numeric QR IDs are also permanent, independent of row order.
// 0–7 use 4 bits, 8–23 use 6, 24–278 use 10. 160–264 are reserved for fixed offsets.
const entries: readonly (readonly [string, string, number])[] = [
  ["pago-pago", "PPG", 24],
  ["honolulu", "HNL", 25],
  ["anchorage", "ANC", 26],
  ["los-angeles", "LAX", 10],
  ["vancouver", "YVR", 20],
  ["denver", "DEN", 27],
  ["chicago", "CHI", 19],
  ["mexico-city", "MEX", 28],
  ["new-york", "NYC", 1],
  ["toronto", "YTO", 18],
  ["bogota", "BOG", 29],
  ["halifax", "YHZ", 30],
  ["st-johns", "YYT", 31],
  ["sao-paulo", "SAO", 32],
  ["buenos-aires", "BUE", 33],
  ["noronha", "FEN", 34],
  ["azores", "AZO", 35],
  ["london", "LON", 2],
  ["reykjavik", "REK", 36],
  ["paris", "PAR", 8],
  ["berlin", "BER", 12],
  ["krakow", "KRK", 37],
  ["milan", "MIL", 38],
  ["cairo", "CAI", 39],
  ["johannesburg", "JNB", 40],
  ["istanbul", "IST", 41],
  ["moscow", "MOW", 42],
  ["tehran", "THR", 43],
  ["dubai", "DXB", 15],
  ["kabul", "KBL", 44],
  ["karachi", "KHI", 45],
  ["new-delhi", "DEL", 16],
  ["kathmandu", "KTM", 46],
  ["dhaka", "DAC", 47],
  ["yangon", "RGN", 48],
  ["bangkok", "BKK", 21],
  ["singapore", "SIN", 9],
  ["hong-kong", "HKG", 5],
  ["beijing", "PEK", 7],
  ["shanghai", "SHA", 6],
  ["guangzhou", "CAN", 0],
  ["taipei", "TPE", 14],
  ["tokyo", "TYO", 4],
  ["seoul", "SEL", 13],
  ["perth", "PER", 49],
  ["adelaide", "ADL", 50],
  ["darwin", "DRW", 51],
  ["sydney", "SYD", 3],
  ["brisbane", "BNE", 52],
  ["noumea", "NOU", 53],
  ["auckland", "AKL", 54],
  ["chatham", "CHT", 55],
  ["apia", "APW", 56],
  ["kiritimati", "CXI", 57],
  ["san-francisco", "SFO", 11],
  ["seattle", "SEA", 58],
  ["boston", "BOS", 59],
  ["washington", "WAS", 60],
  ["houston", "HOU", 61],
  ["miami", "MIA", 62],
  ["phoenix", "PHX", 63],
  ["las-vegas", "LAS", 64],
  ["montreal", "YMQ", 65],
  ["calgary", "YYC", 66],
  ["lima", "LIM", 67],
  ["santiago", "SCL", 68],
  ["rio", "RIO", 69],
  ["caracas", "CCS", 70],
  ["rome", "ROM", 23],
  ["madrid", "MAD", 71],
  ["amsterdam", "AMS", 22],
  ["zurich", "ZRH", 72],
  ["vienna", "VIE", 73],
  ["warsaw", "WAW", 74],
  ["brussels", "BRU", 75],
  ["stockholm", "STO", 76],
  ["oslo", "OSL", 77],
  ["copenhagen", "CPH", 78],
  ["helsinki", "HEL", 79],
  ["lisbon", "LIS", 80],
  ["dublin", "DUB", 81],
  ["athens", "ATH", 82],
  ["prague", "PRG", 83],
  ["budapest", "BUD", 84],
  ["kyiv", "KYI", 85],
  ["shenzhen", "SZX", 86],
  ["chengdu", "CTU", 87],
  ["chongqing", "CKG", 88],
  ["macau", "MFM", 89],
  ["kuala-lumpur", "KUL", 90],
  ["jakarta", "JKT", 91],
  ["manila", "MNL", 92],
  ["ho-chi-minh", "SGN", 93],
  ["osaka", "OSA", 94],
  ["mumbai", "BOM", 17],
  ["colombo", "CMB", 95],
  ["riyadh", "RUH", 96],
  ["doha", "DOH", 97],
  ["jerusalem", "JRS", 98],
  ["nairobi", "NBO", 99],
  ["lagos", "LOS", 100],
  ["casablanca", "CAS", 101],
  ["cape-town", "CPT", 102],
  ["accra", "ACC", 103],
  ["eucla", "EUC", 104],
  ["lord-howe", "LDH", 105],
  ["marquesas", "MQS", 106],
  ["melbourne", "MEL", 107],
  ["suva", "SUV", 108],
  ["port-moresby", "POM", 109],
  ["tbilisi", "TBS", 110],
  ["almaty", "ALA", 111],
  ["zone-pt", "RPT", 112],
  ["zone-mt", "RMT", 113],
  ["zone-ct", "RCT", 114],
  ["zone-et", "RET", 115],
  ["zone-at", "RAT", 116],
  ["zone-akt", "RAK", 117],
  ["zone-hst", "RHST", 118],
  ["zone-az", "RAZ", 119],
  ["zone-nt", "RNT", 120],
  ["zone-uk", "RUK", 121],
  ["zone-wet", "RWET", 122],
  ["zone-cet", "RCET", 123],
  ["zone-eet", "REET", 124],
  ["zone-cst-cn", "RCST", 125],
  ["zone-hkt", "RHKT", 126],
  ["zone-jst", "RJST", 127],
  ["zone-kst", "RKST", 128],
  ["zone-sgt", "RSGT", 129],
  ["zone-ist-in", "RIST", 130],
  ["zone-awst", "RAWST", 131],
  ["zone-acst", "RACST", 132],
  ["zone-aest", "RAEST", 133],
  ["zone-darwin", "RDRW", 134],
  ["zone-brisbane", "RBNE", 135],
  ["zone-nzst", "RNZST", 136],
  ["browser-local", "LOC", 137],
];
const byId = new Map<string, string>(entries.map(([id, code]) => [id, code]));
const byCode = new Map<string, string>(entries.map(([id, code]) => [code, id]));
if (byId.size !== entries.length || byCode.size !== entries.length) throw Error("Duplicate share code");

function fixedMinutes(id: string): number | null {
  const m = /^fixed-utc-([mp])(0|[1-9]\d*)$/.exec(id);
  if (!m) return null;
  const n = Number(m[2]) * (m[1] === "m" ? -1 : 1);
  return n >= -720 && n <= 840 && n % 15 === 0 && !(m[1] === "m" && n === 0) ? n : null;
}
export function shareCode(id: string): string {
  const code = byId.get(id);
  if (code) return code;
  const n = fixedMinutes(id);
  if (n === null) throw Error("Unknown share clock");
  const v = Math.abs(n);
  return (n < 0 ? "UM" : "UP") + String(Math.floor(v / 60)).padStart(2, "0") + String(v % 60).padStart(2, "0");
}
export function clockId(code: string): string {
  const id = byCode.get(code);
  if (id) return id;
  const m = /^U([PM])(\d{2})(\d{2})$/.exec(code);
  if (!m || Number(m[3]) >= 60) throw Error("Unknown share code");
  const v = Number(m[2]) * 60 + Number(m[3]);
  const fixed = "fixed-utc-" + (m[1] === "M" ? "m" : "p") + v;
  if (fixedMinutes(fixed) === null || shareCode(fixed) !== code) throw Error("Invalid fixed offset");
  return fixed;
}

const numericById = new Map(entries.map(([id, , n]) => [id, n]));
const idByNumeric = new Map(entries.map(([id, , n]) => [n, id]));
if (numericById.size !== entries.length || idByNumeric.size !== entries.length ||
    entries.some(([, , n]) => !Number.isSafeInteger(n) || n < 0 || (n >= 160 && n <= 264)))
  throw Error("Invalid numeric share mapping");
export function numericClockId(id: string): number {
  const n = numericById.get(id);
  if (n !== undefined) return n;
  const minutes = fixedMinutes(id);
  if (minutes === null) throw Error("Unknown share clock");
  return 160 + (minutes + 720) / 15;
}
export function clockFromNumeric(n: number): string {
  const id = idByNumeric.get(n);
  if (id !== undefined) return id;
  if (!Number.isInteger(n) || n < 160 || n > 264) throw Error("Unknown numeric clock");
  const minutes = (n - 160) * 15 - 720;
  return "fixed-utc-" + (minutes < 0 ? "m" : "p") + Math.abs(minutes);
}
