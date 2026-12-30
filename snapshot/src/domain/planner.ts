import * as E from "../domain/engine";
import { typography } from "./preferences";
import {
  plain,
  integer,
  type State,
  type Config,
  type Profile,
  type ReadView,
  type Wall,
  type CalendarDate,
  type HasCity,
} from "./types";
const defaultProfile = (): Profile => ({
  note: "",
  contacts: [],
  start: 540,
  end: 1020,
  contactStart: 420,
  contactEnd: 1320,
  days: [1, 2, 3, 4, 5],
  restDates: [],
});
const own = (o: object, k: string) =>
  Object.prototype.hasOwnProperty.call(o, k);
const clone = <T>(o: T): T => structuredClone(o);
const textOk = (s: unknown, n: number): s is string =>
  typeof s === "string" && s.length <= n;
const minute = (n: unknown): n is number => integer(n) && n >= 0 && n < 1440;
function validateProfile(p: unknown): Profile {
  if (
    !plain(p) ||
    !textOk(p.note, 120) ||
    !Array.isArray(p.contacts) ||
    p.contacts.length > 20 ||
    p.contacts.some((s) => !textOk(s, 120)) ||
    !minute(p.start) ||
    !minute(p.end) ||
    !minute(p.contactStart) ||
    !minute(p.contactEnd) ||
    p.start === p.end ||
    p.contactStart === p.contactEnd ||
    !Array.isArray(p.days) ||
    p.days.length > 7 ||
    p.days.some((d) => !Number.isInteger(d) || d < 0 || d > 6) ||
    new Set(p.days).size !== p.days.length ||
    !Array.isArray(p.restDates) ||
    p.restDates.length > 366 ||
    p.restDates.some(
      (s) => typeof s !== "string" || !E.parseInput(s + "T00:00"),
    ) ||
    new Set(p.restDates).size !== p.restDates.length
  )
    throw Error("profile");
  return {
    note: p.note,
    contacts: [...p.contacts],
    start: p.start,
    end: p.end,
    contactStart: p.contactStart,
    contactEnd: p.contactEnd,
    days: [...p.days],
    restDates: [...p.restDates],
  };
}
type Legacy = Omit<
  Config,
  "homeMode" | "showSolar" | "showPhase" | "typography"
> &
  Partial<Config>;
function snapshot(s: Legacy): Config {
  const {
    home,
    homeMode = "manual",
    others,
    step,
    format,
    dst,
    offsetMode,
    compact,
    dockCollapsed,
    showWork,
    showDst,
    showSolar = true,
    showPhase = false,
    animateSky,
    profiles = {},
  } = s;
  return clone({
    home,
    homeMode,
    others,
    step,
    format,
    dst,
    offsetMode,
    compact,
    dockCollapsed,
    showWork,
    showDst,
    showSolar,
    showPhase,
    animateSky,
    profiles,
    typography: typography(s.typography),
  });
}
function validateConfig(s: unknown, hasCity: HasCity): Config {
  if (
    !plain(s) ||
    typeof s.home !== "string" ||
    !hasCity(s.home) ||
    !Array.isArray(s.others) ||
    s.others.length > 500 ||
    s.others.some(
      (id) => typeof id !== "string" || !hasCity(id) || id === s.home,
    ) ||
    new Set(s.others).size !== s.others.length ||
    !integer(s.step) ||
    ![1, 5, 10, 15, 30, 60, 120, 240, 360, 720, 1440].includes(s.step) ||
    (s.format !== 12 && s.format !== 24) ||
    (s.offsetMode !== "home" && s.offsetMode !== "utc") ||
    !plain(s.profiles) ||
    Object.keys(s.profiles).length > 500
  )
    throw Error("group config");
  const homeMode = own(s, "homeMode") ? s.homeMode : "manual";
  if (
    homeMode !== "browser" &&
    homeMode !== "manual" &&
    homeMode !== "location"
  )
    throw Error("homeMode");
  if (s.typography !== undefined && typography(s.typography) !== s.typography)
    throw Error("typography");
  const flag = (key: string, fallback?: boolean) => {
    const value = own(s, key) ? s[key] : fallback;
    if (typeof value !== "boolean") throw Error(key);
    return value;
  };
  const profiles: Record<string, Profile> = Object.create(null);
  for (const [id, p] of Object.entries(s.profiles)) {
    if (!hasCity(id)) throw Error("city profile");
    profiles[id] = validateProfile(p);
  }
  return {
    home: s.home,
    homeMode,
    others: [...s.others],
    step: s.step,
    format: s.format,
    offsetMode: s.offsetMode,
    profiles,
    typography: typography(s.typography),
    dst: flag("dst"),
    compact: flag("compact"),
    dockCollapsed: flag("dockCollapsed"),
    showWork: flag("showWork"),
    showDst: flag("showDst"),
    animateSky: flag("animateSky"),
    showSolar: flag("showSolar", true),
    showPhase: flag("showPhase", false),
  };
}
function validateGroups(data: unknown, hasCity: HasCity) {
  if (
    !plain(data) ||
    !Array.isArray(data.groups) ||
    data.groups.length < 1 ||
    data.groups.length > 30 ||
    typeof data.activeGroup !== "string"
  )
    throw Error("groups");
  const ids = new Set(),
    groups = data.groups.map((g) => {
      if (
        !plain(g) ||
        typeof g.id !== "string" ||
        !/^[a-zA-Z0-9_-]{1,60}$/.test(g.id) ||
        ids.has(g.id) ||
        !textOk(g.name, 60) ||
        !g.name.trim()
      )
        throw Error("group");
      ids.add(g.id);
      return {
        id: g.id,
        name: g.name.trim(),
        config: validateConfig(g.config, hasCity),
      };
    });
  if (!ids.has(data.activeGroup)) throw Error("active group");
  return { groups, activeGroup: data.activeGroup };
}
function migrate(s: Legacy) {
  return {
    groups: [{ id: "default", name: "Default", config: snapshot(s) }],
    activeGroup: "default",
  };
}
function syncGroup(s: State) {
  const g = s.groups.find((g) => g.id === s.activeGroup);
  if (g) g.config = snapshot(s);
}
function applyGroup(s: State, id: string) {
  const g = s.groups.find((g) => g.id === id);
  if (!g) throw Error("unknown group");
  Object.assign(s, clone(g.config));
  s.activeGroup = id;
}
function applyVisualDefaults(s: State, version: unknown) {
  if (version !== 1) {
    for (const g of s.groups) {
      g.config.showDst = true;
      g.config.animateSky = true;
    }
    s.showDst = true;
    s.animateSky = true;
  }
  s.visualDefaultsVersion = 1;
}
function applyCompactDefault(s: State, version: unknown) {
  if (version !== 1) {
    for (const g of s.groups) g.config.compact = true;
    s.compact = true;
  }
  s.compactDefaultVersion = 1;
}
function resetItems(
  s: State,
  d: Config,
  selected: Set<string>,
  now = Date.now(),
) {
  const copy = (keys: (keyof Config)[]) => {
    for (const k of keys) Object.assign(s, { [k]: clone(d[k]) });
  };
  if (selected.has("clock")) copy(["format", "dst", "offsetMode"]);
  if (selected.has("ruler")) copy(["step", "dockCollapsed"]);
  if (selected.has("appearance"))
    copy([
      "compact",
      "showWork",
      "showDst",
      "showSolar",
      "showPhase",
      "animateSky",
      "typography",
    ]);
  if (selected.has("home")) copy(["home", "homeMode"]);
  if (selected.has("cities")) copy(["others"]);
  if (selected.has("home") || selected.has("cities"))
    s.others = [...new Set(s.others)].filter((id) => id !== s.home);
  if (selected.has("notes") || selected.has("schedule")) {
    const profiles: Record<string, Profile> = Object.create(null);
    for (const [id, old] of Object.entries(s.profiles)) {
      const p = selected.has("schedule") ? defaultProfile() : clone(old);
      if (!selected.has("notes")) {
        p.note = old.note;
        p.contacts = [...old.contacts];
      } else {
        p.note = "";
        p.contacts = [];
      }
      profiles[id] = p;
    }
    s.profiles = profiles;
  }
  if (selected.has("time")) {
    s.live = true;
    s.instant = now;
  }
  if (selected.has("groups"))
    s.groups = s.groups.filter((g) => g.id === s.activeGroup);
}
function profile(s: ReadView<State>, id: string) {
  return own(s.profiles, id) ? s.profiles[id]! : defaultProfile();
}
const dateKey = (p: CalendarDate) =>
  String(p.year).padStart(4, "0") +
  "-" +
  String(p.month).padStart(2, "0") +
  "-" +
  String(p.day).padStart(2, "0");
function dayAllowed(p: Wall, profile: ReadView<Profile>) {
  const day = new Date(E.utc(p)).getUTCDay();
  return profile.days.includes(day) && !profile.restDates.includes(dateKey(p));
}
function inside(m: number, start: number, end: number) {
  return start < end ? m >= start && m < end : m >= start || m < end;
}
function status(
  p: Wall,
  pr: ReadView<Profile>,
): "work" | "contact" | "rest" | "off" {
  const m = p.hour * 60 + p.minute,
    workingDay = dayAllowed(p, pr),
    overnight = pr.start > pr.end && m < pr.end;
  const owner = overnight ? E.parts(E.utc(p) - E.DAY, "UTC") : p;
  if (inside(m, pr.start, pr.end) && dayAllowed(owner, pr)) return "work";
  if (!workingDay) return "off";
  return inside(m, pr.contactStart, pr.contactEnd) ? "contact" : "rest";
}
export {
  defaultProfile,
  validateProfile,
  snapshot,
  validateConfig,
  validateGroups,
  migrate,
  syncGroup,
  applyGroup,
  applyVisualDefaults,
  applyCompactDefault,
  resetItems,
  profile,
  dateKey,
  status,
  inside,
};
