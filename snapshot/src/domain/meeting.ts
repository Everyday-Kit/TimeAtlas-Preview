import * as E from "../domain/engine";

import * as G from "./planner";
import {
  integer,
  plain,
  type Wall,
  type Zone,
  type Config,
  type Bounds,
  type Profile,
  type ReadView,
  type Share,
  type Metadata,
  type HasCity,
} from "./types";
type Track = ReturnType<typeof timeline>;
export type Score = NonNullable<ReturnType<typeof scoreSlot>>;
export type Candidate = Score & { delta: number };
export type Run = Bounds & { code: string };
/* UTC minute-resolution meeting search, private shared views and RFC 5545 export. */

const M = E.MIN;
export const MEETING_DURATIONS: readonly number[] = [15, 30, 45, 60, 90, 120];
function boundary(date: string, c: Zone, dst: boolean) {
  const p = E.parseInput(date + "T00:00");
  if (!p) throw Error("date");
  const wall = E.utc(p);
  for (let i = 0; i < 1440; i++) {
    const a = E.fromWall(E.parts(wall + i * M, "UTC"), c, dst);
    if (a.length) return a[0]!;
  }
  return null;
}
function dayBounds(date: string, c: Zone, dst: boolean) {
  const p = E.parseInput(date + "T00:00");
  if (!p) throw Error("date");
  const start = boundary(date, c, dst);
  if (start === null) return null;
  let end = null;
  for (let i = 1; i <= 3 && end === null; i++)
    end = boundary(G.dateKey(E.parts(E.utc(p) + i * E.DAY, "UTC")), c, dst);
  if (end === null || end <= start) throw Error("boundary");
  return { start, end };
}
function timeline(
  bounds: Bounds,
  c: Zone,
  pr: ReadView<Profile>,
  dst: boolean,
  allowDaysOff = false,
) {
  const lookup = G.queryDays(pr);
  let estimated = false;
  // Inspect only dates actually used, including previous-day overnight shifts.
  const day = (key: string) => {
    const value = lookup(key);
    estimated ||= value.estimated;
    return value;
  };
  const n = Math.round((bounds.end - bounds.start) / M),
    cost = new Int32Array(n + 1),
    outside = new Int32Array(n + 1),
    hard = new Int32Array(n + 1),
    excluded = new Int32Array(n + 1),
    codes = new Uint8Array(n),
    before = new Int32Array(n + 1),
    after = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) {
    const p = E.local(bounds.start + i * M, c, dst),
      s = G.status(p, pr, day),
      code = s === "work" ? 0 : s === "contact" ? 1 : s === "rest" ? 2 : 3;
    codes[i] = code;
    excluded[i + 1] =
      excluded[i]! +
      Number(code === 3 && (!allowDaysOff || !!day(G.dateKey(p)).manual));
    cost[i + 1] = cost[i]! + (code === 0 ? 0 : code === 1 ? 1 : 4);
    outside[i + 1] = outside[i]! + (code > 0 ? 1 : 0);
    hard[i + 1] = hard[i]! + (code >= 2 ? 1 : 0);
    const m = p.hour * 60 + p.minute;
    const untilStart = (pr.start - m + 1440) % 1440,
      sinceEnd = (m - pr.end + 1440) % 1440;
    before[i + 1] =
      before[i]! + (code > 0 && code !== 3 && untilStart <= sinceEnd ? 1 : 0);
    after[i + 1] =
      after[i]! + (code > 0 && code !== 3 && untilStart > sinceEnd ? 1 : 0);
  }
  return { cost, outside, hard, excluded, codes, before, after, estimated };
}
function rank(bounds: Bounds, tracks: Track[], duration: number, limit = 5) {
  if (
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 720 ||
    !tracks.length
  )
    throw Error("duration");
  const n = Math.round((bounds.end - bounds.start) / M),
    overlap = [];
  let begin = -1;
  for (let i = 0; i <= n; i++) {
    const all = i < n && tracks.every((t) => t.codes[i] === 0);
    if (all && begin < 0) begin = i;
    if (!all && begin >= 0) {
      overlap.push({
        start: bounds.start + begin * M,
        end: bounds.start + i * M,
        minutes: i - begin,
      });
      begin = -1;
    }
  }
  const slots = [];
  for (let i = 0; i + duration <= n; i++) {
    const j = i + duration;
    let total = 0,
      worst = 0,
      off = 0;
    for (const t of tracks) {
      const c = t.cost[j]! - t.cost[i]!;
      total += c;
      worst = Math.max(worst, c);
      off += t.outside[j]! - t.outside[i]!;
    }
    slots.push({
      i,
      j,
      total,
      worst,
      off,
      start: bounds.start + i * M,
      end: bounds.start + j * M,
    });
  }
  slots.sort(
    (a, b) =>
      a.total - b.total || a.worst - b.worst || a.off - b.off || a.i - b.i,
  );
  const picks: (Score & { i: number; j: number })[] = [];
  for (const s of slots) {
    if (picks.every((p) => s.j <= p.i || s.i >= p.j)) {
      const per = tracks.map((t) => ({
        outside: t.outside[s.j]! - t.outside[s.i]!,
        hard: t.hard[s.j]! - t.hard[s.i]!,
        before: t.before[s.j]! - t.before[s.i]!,
        after: t.after[s.j]! - t.after[s.i]!,
      }));
      picks.push({ ...s, per });
      if (picks.length >= limit) break;
    }
  }
  return {
    overlap,
    slots: picks,
    longest: overlap.reduce<(Bounds & { minutes: number }) | null>(
      (a, b) => (!a || b.minutes > a.minutes ? b : a),
      null,
    ),
  };
}
// Plan around the requested instant, rather than picking arbitrary times all day.
const LEAD = 30 * M,
  WINDOW = 360 * M;
function earliest(now: number) {
  return Math.ceil((now + LEAD) / M) * M;
}
function isFuture(start: number, now: number) {
  return start >= now + LEAD;
}
function nearbyBounds(target: number, duration: number, now: number) {
  const first = Math.max(target - WINDOW, earliest(now)),
    last = target + WINDOW;
  return first > last ? null : { start: first, end: last + duration * M };
}
function scoreSlot(
  bounds: Bounds,
  tracks: Track[],
  start: number,
  duration: number,
) {
  if (
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 720 ||
    !tracks.length
  )
    throw Error("duration");
  const n = Math.round((bounds.end - bounds.start) / M),
    i = (start - bounds.start) / M,
    j = i + duration;
  if (!Number.isInteger(i) || i < 0 || j > n) return null;
  let total = 0,
    worst = 0,
    off = 0;
  const per = tracks.map((t) => {
    const c = t.cost[j]! - t.cost[i]!,
      outside = t.outside[j]! - t.outside[i]!;
    total += c;
    worst = Math.max(worst, c);
    off += outside;
    return {
      outside,
      hard: t.hard[j]! - t.hard[i]!,
      before: t.before[j]! - t.before[i]!,
      after: t.after[j]! - t.after[i]!,
    };
  });
  return { start, end: start + duration * M, total, worst, off, per };
}
const TITLE_MAX = 80,
  DESCRIPTION_MAX = 240;
const singleLine = (s: string) =>
  s.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ");
function meetingMetadata(value: Metadata = {}) {
  const title = value.title ?? "",
    description = value.description ?? "";
  if (
    typeof title !== "string" ||
    typeof description !== "string" ||
    title.length > TITLE_MAX ||
    description.length > DESCRIPTION_MAX ||
    singleLine(title) !== title ||
    singleLine(description) !== description
  )
    throw Error("meeting metadata");
  return { title: title.trim(), description: description.trim() };
}
function alignedStart(at: number, city: Zone, dst: boolean, duration: number) {
  const local = E.local(at, city, dst);
  return (local.hour * 60 + local.minute) % duration === 0;
}
// Search actual UTC minutes, not nominal wall times: repeated and skipped
// civil hours are naturally handled. Prefer later on equal distance.
function alignStart(
  target: number,
  city: Zone,
  dst: boolean,
  duration: number,
  now: number,
  min = -Infinity,
  max = Infinity,
) {
  if (!MEETING_DURATIONS.includes(duration) || !Number.isFinite(target))
    throw Error("alignment");
  const lo = Math.max(earliest(now), Math.ceil(min / M) * M),
    hi = Math.floor(max / M) * M;
  if (lo > hi) return null;
  const center = Math.max(lo, Math.min(hi, Math.round(target / M) * M));
  for (let d = 0; d <= duration * 2; d++) {
    const later = center + d * M,
      earlier = center - d * M;
    if (later <= hi && alignedStart(later, city, dst, duration)) return later;
    if (d && earlier >= lo && alignedStart(earlier, city, dst, duration))
      return earlier;
  }
  return null;
}
// The minimum lead time applies independently of duration alignment.
function normalizeStart(
  target: number,
  city: Zone,
  dst: boolean,
  duration: number,
  align: boolean,
  now: number,
  min = -Infinity,
  max = Infinity,
) {
  if (!Number.isFinite(target)) return null;
  const lo = Math.max(earliest(now), Math.ceil(min / M) * M),
    hi = Math.floor(max / M) * M;
  if (lo > hi) return null;
  return align
    ? alignStart(target, city, dst, duration, now, lo, hi)
    : Math.max(lo, Math.min(hi, Math.round(target / M) * M));
}
// Quick buttons promise an exact elapsed-time change, never a different interval.
function quickStart(
  start: number,
  delta: number,
  city: Zone,
  dst: boolean,
  duration: number,
  align: boolean,
  now: number,
) {
  if (
    !Number.isFinite(start) ||
    ![-120, -90, -60, -45, -30, -15, 15, 30, 45, 60, 90, 120].includes(delta)
  )
    return null;
  const target = start + delta * M;
  if (
    !isFuture(target, now) ||
    (align &&
      (delta % duration !== 0 || !alignedStart(target, city, dst, duration)))
  )
    return null;
  const value = E.inputValue(E.local(target, city, dst));
  if (!E.parseInput(value) || value > "2100-12-30T23:59") return null;
  return target;
}
function recommend(
  bounds: Bounds | null,
  tracks: Track[],
  target: number,
  duration: number,
  now: number,
  accept: ((at: number) => boolean) | null = null,
) {
  if (
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 720 ||
    !tracks.length
  )
    throw Error("duration");
  if (!bounds) return { preferred: null, earlier: [], later: [] };
  function slot(start: number) {
    if (!isFuture(start, now) || (accept && !accept(start))) return null;
    const i = (start - bounds!.start) / M;
    if (
      start !== target &&
      tracks.some((t) => t.excluded[i + duration] !== t.excluded[i])
    )
      return null;
    const scored = scoreSlot(bounds!, tracks, start, duration);
    return scored ? { ...scored, delta: (start - target) / M } : null;
  }
  const preferred = slot(target),
    before = [],
    after = [];
  for (let d = accept ? 1 : 15; d <= 360; d += accept ? 1 : 15) {
    const a = slot(target - d * M),
      b = slot(target + d * M);
    if (a) before.push(a);
    if (b) after.push(b);
  }
  function picks(list: Candidate[]) {
    list.sort(
      (a, b) =>
        a.total - b.total ||
        a.worst - b.worst ||
        Math.abs(a.delta) - Math.abs(b.delta) ||
        a.off - b.off,
    );
    const out: Candidate[] = [];
    for (const item of list) {
      if (
        out.every(
          (p) => Math.abs(p.start - item.start) >= Math.min(duration, 30) * M,
        )
      ) {
        out.push(item);
        if (out.length === 2) break;
      }
    }
    return out;
  }
  return { preferred, earlier: picks(before), later: picks(after) };
}
function elapsedOffset(selected: number, now: number) {
  const minutes = Math.floor(selected / M) - Math.floor(now / M),
    n = Math.abs(minutes);
  return {
    minutes,
    days: Math.floor(n / 1440),
    hours: Math.floor((n % 1440) / 60),
    remainder: n % 60,
  };
}
function recentCities(
  previous: unknown,
  used: readonly string[],
  hasCity: HasCity,
  limit = 8,
) {
  const old = Array.isArray(previous) ? previous : [],
    added = Array.isArray(used) ? used : [];
  return [
    ...new Set(
      [...added, ...old].filter((id) => typeof id === "string" && hasCity(id)),
    ),
  ].slice(0, limit);
}
// Compact local interval: repeat only calendar/offset information that changes.
function compactMeetingRange(
  start: number,
  end: number,
  city: Zone,
  dst: boolean,
  format = 24,
  zh = false,
) {
  const a = E.local(start, city, dst),
    b = E.local(end, city, dst),
    oa = E.effective(start, city, dst),
    ob = E.effective(end, city, dst);
  const crossYear = a.year !== b.year,
    crossDay = G.dateKey(a) !== G.dateKey(b);
  const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ],
    pad = (n: number) => String(n).padStart(2, "0");
  const date = (p: Wall) =>
    zh
      ? (crossYear ? p.year + "年" : "") + p.month + "月" + p.day + "日"
      : p.day + " " + months[p.month - 1] + (crossYear ? " " + p.year : "");
  const time = (p: Wall) =>
    pad(format === 12 ? p.hour % 12 || 12 : p.hour) +
    ":" +
    pad(p.minute) +
    (format === 12
      ? p.hour < 12
        ? zh
          ? " 上午"
          : " AM"
        : zh
          ? " 下午"
          : " PM"
      : "");
  const zone = (o: number) => " (UTC" + E.offsetLabel(o) + ")";
  return (
    date(a) +
    " " +
    time(a) +
    (oa !== ob ? zone(oa) : "") +
    " – " +
    (crossDay ? date(b) + " " : "") +
    time(b) +
    zone(ob)
  );
}
function meetingSummary(slot: Score) {
  const counts = { work: 0, contact: 0, rest: 0 };
  for (const item of slot.per)
    counts[item.hard > 0 ? "rest" : item.outside > 0 ? "contact" : "work"]++;
  return counts;
}
function availabilityRuns(start: number, end: number, rows: Run[][]) {
  const events = new Map<number, [number, number, number]>(),
    add = (at: number, work: number, contact: number, off: number) => {
      const a = events.get(at) || [0, 0, 0];
      a[0] += work;
      a[1] += contact;
      a[2] += off;
      events.set(at, a);
    };
  add(start, 0, 0, 0);
  add(end, 0, 0, 0);
  for (const runs of rows)
    for (const run of runs) {
      const a = Math.max(start, run.start),
        b = Math.min(end, run.end);
      if (a >= b) continue;
      const work = run.code === "work" ? 1 : 0,
        contact = run.code === "contact" ? 1 : 0,
        off = run.code === "off" ? 1 : 0;
      if (work || contact || off) {
        add(a, work, contact, off);
        add(b, -work, -contact, -off);
      }
    }
  let work = 0,
    contact = 0,
    off = 0,
    prior = start;
  const result: (Bounds & {
    work: number;
    rest: number;
    off: number;
    contact: number;
  })[] = [];
  for (const at of [...events.keys()].sort((a, b) => a - b)) {
    if (at > prior) {
      const rest = rows.length - work - contact - off,
        last = result[result.length - 1];
      if (
        last &&
        last.work === work &&
        last.contact === contact &&
        last.rest === rest &&
        last.off === off
      )
        last.end = at;
      else result.push({ start: prior, end: at, work, contact, rest, off });
    }
    const delta = events.get(at)!;
    work += delta[0];
    contact += delta[1];
    off += delta[2];
    prior = at;
  }
  return result;
}
function scheduleRuns(
  start: number,
  end: number,
  city: Zone,
  profile: ReadView<Profile>,
  dst: boolean,
) {
  const day = G.queryDays(profile);
  const runs = [];
  let last: (Bounds & { code: ReturnType<typeof G.status> }) | null = null;
  for (let at = start; at < end; at += M) {
    const code = G.status(E.local(at, city, dst), profile, day);
    if (last && last.code === code) last.end = Math.min(at + M, end);
    else {
      last = { start: at, end: Math.min(at + M, end), code };
      runs.push(last);
    }
  }
  return runs;
}
// The home city's actual civil day, extended when a meeting crosses midnight.
function graphicBounds(start: number, end: number, city: Zone, dst: boolean) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)
    throw Error("graphic interval");
  const day = dayBounds(G.dateKey(E.local(start, city, dst)), city, dst);
  if (!day) throw Error("graphic day");
  const last =
    end <= day.end
      ? day.end
      : day.end + Math.ceil((end - day.end) / (6 * 60 * M)) * 6 * 60 * M;
  const ticks = [day.start],
    first = E.local(day.start, city, dst),
    date = E.utc({ year: first.year, month: first.month, day: first.day });
  for (let i = 0; i < 4; i++)
    for (const hour of [0, 6, 12, 18]) {
      const wall = E.parts(date + i * E.DAY + hour * 60 * M, "UTC");
      for (const at of E.fromWall(wall, city, dst))
        if (at > day.start && at < last) ticks.push(at);
    }
  ticks.push(last);
  ticks.sort((a, b) => a - b);
  const minGap = (last - day.start) * 0.095,
    out = [day.start];
  for (const at of [...new Set(ticks)].slice(1, -1))
    if (at - out[out.length - 1]! >= minGap && last - at >= minGap)
      out.push(at);
  out.push(last);
  return { start: day.start, end: last, dayEnd: day.end, ticks: out };
}
// A stable elapsed-time window around the original preferred start.
// Include the full meeting even at either end of the +/-12h slider.
function centeredBounds(anchor: number, duration: number) {
  if (
    !Number.isFinite(anchor) ||
    anchor % M !== 0 ||
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 720
  )
    throw Error("centered bounds");
  return {
    start: anchor - 720 * M,
    end: anchor + (720 + duration) * M,
    anchor,
  };
}
function centeredGraphicBounds(anchor: number, duration: number) {
  const b = centeredBounds(anchor, duration),
    ticks = Array.from(
      { length: 5 },
      (_, i) => b.start + Math.round((((b.end - b.start) / M) * i) / 4) * M,
    );
  return { ...b, ticks };
}
function shareOptions(kind: string, duration: number | null, fixed: boolean) {
  const time = kind === "time" || kind === "image",
    hasDuration = integer(duration) && duration >= 1 && duration <= 720;
  return {
    choose: time && !fixed,
    summary: time && fixed && hasDuration,
    calendar: time && hasDuration,
    duration: time && hasDuration ? duration : null,
  };
}
function sharePayload(
  s: ReadView<Config>,
  ms: number,
  localCity: Zone,
  kind: string,
  ids: readonly string[] = [s.home, ...s.others],
  duration: number | null = null,
  metadata: Metadata = {},
) {
  if (!["group", "time"].includes(kind) || !ids.includes(s.home))
    throw Error("share");
  const out: Share = {
    home: s.home,
    others: ids.filter((id) => id !== s.home),
    dst: s.dst,
    format: s.format,
  };
  if (ids.includes("browser-local")) out.localZone = localCity.zone;
  if (kind === "time") {
    out.instant = Math.floor(ms / M) * M;
    if (duration !== null) {
      out.duration = duration;
      const meta = meetingMetadata(metadata);
      if (meta.title) out.title = meta.title;
      if (meta.description) out.description = meta.description;
    }
  }
  return out;
}
function validateShare(x: unknown, hasCity: HasCity) {
  if (
    !plain(x) ||
    typeof x.home !== "string" ||
    !Array.isArray(x.others) ||
    x.others.length > 500 ||
    typeof x.dst !== "boolean" ||
    (x.format !== 12 && x.format !== 24)
  )
    throw Error("share");
  const ids = [x.home, ...x.others];
  if (
    ids.some((id) => typeof id !== "string" || !hasCity(id)) ||
    new Set(ids).size !== ids.length
  )
    throw Error("cities");
  if (
    ids.includes("browser-local") &&
    (typeof x.localZone !== "string" ||
      x.localZone.length > 100 ||
      !E.canonical(x.localZone))
  )
    throw Error("zone");
  if (
    x.instant !== undefined &&
    (!integer(x.instant) ||
      x.instant < Date.UTC(1899, 11, 30) ||
      x.instant > Date.UTC(2101, 0, 2))
  )
    throw Error("instant");
  if (
    x.duration !== undefined &&
    (!integer(x.duration) ||
      x.duration < 1 ||
      x.duration > 720 ||
      x.instant === undefined)
  )
    throw Error("duration");
  if (
    (x.title !== undefined || x.description !== undefined) &&
    x.duration === undefined
  )
    throw Error("meeting metadata without duration");
  if (
    (x.title !== undefined && typeof x.title !== "string") ||
    (x.description !== undefined && typeof x.description !== "string")
  )
    throw Error("metadata");
  const meta = meetingMetadata({ title: x.title, description: x.description });
  return {
    home: x.home,
    others: [...x.others],
    dst: x.dst,
    format: x.format,
    localZone: typeof x.localZone === "string" ? x.localZone : undefined,
    instant: x.instant,
    duration: x.duration,
    ...meta,
  };
}
const icsDate = (ms: number) =>
  new Date(ms)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
const esc = (s: string) =>
  String(s)
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
function fold(line: string) {
  let result = "",
    length = 0;
  for (const ch of line) {
    const cp = ch.codePointAt(0)!,
      bytes = cp < 128 ? 1 : cp < 2048 ? 2 : cp < 65536 ? 3 : 4;
    if (length + bytes > 75) {
      result += "\r\n ";
      length = 1;
    }
    result += ch;
    length += bytes;
  }
  return result;
}
function calendar({
  start,
  end,
  title,
  description,
  uid,
  now,
}: Bounds & Required<Metadata> & { uid: string; now: number }) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start)
    throw Error("event");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Everyday-Kit//TimeAtlas//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    "UID:" + esc(uid),
    "DTSTAMP:" + icsDate(now),
    "DTSTART:" + icsDate(start),
    "DTEND:" + icsDate(end),
    "SUMMARY:" + esc(title),
    "DESCRIPTION:" + esc(description),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}
export {
  dayBounds,
  timeline,
  rank,
  earliest,
  isFuture,
  nearbyBounds,
  scoreSlot,
  recommend,
  meetingMetadata,
  singleLine,
  alignedStart,
  alignStart,
  normalizeStart,
  quickStart,
  scheduleRuns,
  elapsedOffset,
  recentCities,
  compactMeetingRange,
  meetingSummary,
  availabilityRuns,
  graphicBounds,
  centeredBounds,
  centeredGraphicBounds,
  shareOptions,
  sharePayload,
  validateShare,
  calendar,
};
