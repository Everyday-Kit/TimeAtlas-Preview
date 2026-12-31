import { validateCalendars } from "../domain/calendar";
import { createActions, normalizeCities } from "./actions";
import type { ReadView } from "../domain/types";
import { validInstant } from "../services/time-controller";
import * as E from "../domain/engine";
import * as G from "../domain/planner";
import * as P from "../domain/preferences";
import * as Q from "../domain/meeting";
import { decodeShare } from "../domain/share-codec";
import { decodeQrShare, qrShareParam } from "../domain/qr-codec";
import * as Z from "../data/zones";
import {
  plain,
  type Clock,
  type Local,
  type State,
  type Config,
  type Metadata,
} from "../domain/types";
import { cities as catalog } from "../data/cities";
export interface Locked extends Required<Metadata> {
  instant: number;
  duration: number | null;
  ids: readonly string[];
}
export function createSession(storageStatus: (failed: boolean) => void) {
  const supportedZones = new Set(Intl.supportedValuesOf?.("timeZone") || []);
  const cities = catalog.filter(
      (c) => supportedZones.has(c.zone) || E.canonical(c.zone),
    ),
    key = "timeatlas-preview-dwk-time-atlas-v1";
  const byId = new Map<string, Clock>(
    [...cities, ...Z.regional, ...Z.fixed].map((c) => [c.id, c]),
  );
  function clock(id: string) {
    const c = byId.get(id);
    if (!c) throw Error("Unknown clock " + id);
    return c;
  }
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    canon = E.canonical(browserZone) || "UTC";
  const zoneTail = browserZone.split("/").pop()!.replace(/_/g, " ");
  const detected =
    cities.find(
      (c) =>
        c.en.toLowerCase() === zoneTail.toLowerCase() &&
        E.canonical(c.zone) === canon,
    ) ||
    cities.find((c) => c.zone === canon) ||
    cities.find((c) => E.canonical(c.zone) === canon);
  const fallback: Local = {
    type: "browser",
    id: "browser-local",
    en: zoneTail,
    zh: zoneTail,
    zone: canon,
    landmark: "Local skyline",
    path: "M90 90V52h40v38M145 90V31h70v59M230 90V62h40v28M155 42h15m15 0h15m-45 15h15m15 0h15",
  };
  byId.set(fallback.id, fallback);
  const homeDefault = (detected || fallback).id;
  function browserHomeId(id: string | null) {
    const c = id && byId.get(id);
    return c &&
      (c.type === "city" || c.type === "browser") &&
      E.canonical(c.zone) === canon
      ? id
      : homeDefault;
  }

  const defaults: Config & { live: boolean; instant: number } = {
    typography: "modern",
    showWork: false,
    showDst: true,
    showSolar: true,
    showPhase: false,
    animateSky: true,
    profiles: {},
    home: homeDefault,
    homeMode: "browser",
    others: ["new-york", "london", "sydney", "tokyo", "hong-kong"].filter(
      (id) => id !== homeDefault,
    ),
    step: 30,
    format: 24,
    dst: true,
    offsetMode: "home",
    compact: true,
    dockCollapsed: false,
    live: true,
    instant: Date.now(),
  };
  let protectCalendar = false;
  let saved: Record<string, unknown> = {};
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) || "{}");
    if (plain(raw)) saved = raw;
  } catch {}
  const savedHome =
    typeof saved.home === "string" && byId.has(saved.home) ? saved.home : null;
  const state: State = {
    ...defaults,
    groups: [],
    activeGroup: "default",
    typography: P.typography(saved.typography),
    home: savedHome ?? defaults.home,
    others: Array.isArray(saved.others)
      ? saved.others
          .slice(0, 500)
          .filter((id): id is string => typeof id === "string")
      : defaults.others,
    step:
      typeof saved.step === "number" &&
      [1, 5, 10, 15, 30, 60, 120, 240, 360, 720, 1440].includes(saved.step)
        ? saved.step
        : 30,
    format: saved.format === 12 ? 12 : 24,
    dst: saved.dst !== false,
    offsetMode: saved.offsetMode === "utc" ? "utc" : "home",
    compact: saved.compact !== false,
    dockCollapsed: saved.dockCollapsed === true,
    live: saved.live !== false,
    instant: validInstant(saved.instant) ? saved.instant : Date.now(),
  };
  const hasCity = (id: string) => byId.has(id);
  normalizeCities(state, hasCity);
  Object.assign(state, {
    homeMode: savedHome ? "manual" : "browser",
    showWork: false,
    showDst: true,
    showSolar: true,
    showPhase: false,
    animateSky: true,
    profiles: {},
  });
  try {
    Object.assign(
      state,
      G.validateGroups(saved, (id) => byId.has(id)),
    );
    G.applyGroup(state, state.activeGroup);
  } catch {
    Object.assign(state, G.migrate(state));
  }
  // The old release defaulted both features to off. Apply the new defaults once,
  // then respect any explicit choices made in this release or later.
  G.applyVisualDefaults(state, saved.visualDefaultsVersion);
  G.applyCompactDefault(state, saved.compactDefaultVersion);
  if (state.homeMode === "browser") {
    state.home = browserHomeId(state.home);
    normalizeCities(state, hasCity);
  }
  state.calendarVersion = 1;
  state.calendars = {};
  if (saved.calendarVersion !== undefined && saved.calendarVersion !== 1) {
    protectCalendar = true;
    storageStatus(true);
  }
  if (saved.calendarVersion === 1) {
    try {
      state.calendars = validateCalendars(
        saved.calendars,
        (id) => byId.get(id)?.type === "city",
      );
    } catch {
      protectCalendar = true;
      storageStatus(true);
    }
  }
  let sharedView = false,
    lockedShare: Locked | null = null;
  const params = new URLSearchParams(location.search);
  const shortShare = params.get("s");
  const qrParam = qrShareParam(location.hash);
  const shareParam = qrParam ?? shortShare ?? params.get("atlas");
  if (shareParam !== null) {
    try {
      if (shareParam.length > 16000) throw Error("size");
      let x;
      if (qrParam !== null) x = decodeQrShare(qrParam, hasCity);
      else if (shortShare !== null) {
        try {
          x = decodeShare(shortShare, hasCity);
        } catch (error) {
          const legacy = params.get("atlas");
          if (legacy === null || legacy.length > 16000) throw error;
          x = Q.validateShare(JSON.parse(legacy), hasCity);
        }
      } else x = Q.validateShare(JSON.parse(shareParam), hasCity);
      if ([x.home, ...x.others].includes("browser-local")) {
        const zone = E.canonical(x.localZone!)!,
          tail = zone.split("/").pop()!.replace(/_/g, " ");
        byId.set("browser-local", { ...fallback, zone, en: tail, zh: tail });
      }
      const cfg: Config = {
        ...G.snapshot(defaults),
        home: x.home,
        homeMode: "manual",
        others: x.others,
        dst: x.dst,
        format: x.format === 12 ? 12 : 24,
        profiles: {},
      };
      Object.assign(state, cfg, {
        groups: [{ id: "shared", name: "Shared", config: G.snapshot(cfg) }],
        activeGroup: "shared",
        calendars: {},
        live: x.instant === undefined,
        instant: x.instant ?? Date.now(),
      });
      sharedView = true;
      if (x.instant !== undefined)
        lockedShare = Object.freeze({
          instant: x.instant,
          duration: x.duration ?? null,
          ids: Object.freeze([x.home, ...x.others]),
          title: x.title,
          description: x.description,
        });
    } catch {
      sharedView = false;
    }
  }
  const instant = () =>
    lockedShare ? lockedShare.instant : state.live ? Date.now() : state.instant;
  const view: ReadView<State> = state;
  return {
    homeDefault,
    browserZone,
    state: view,
    actions: createActions(state, {
      defaults,
      hasCity,
      browserHomeId,
      instant,
      locked: !!lockedShare,
      write:
        shareParam === null && !protectCalendar
          ? (json) => localStorage.setItem(key, json)
          : null,
      storageStatus,
    }),
    cities,
    byId,
    clock,
    home: () => clock(state.home),
    instant,
    validInstant,
    lockedShare,
    sharedView,
    shareParam,
    browserHomeId,
    canon,
    detected,
    fallback,
    key,
  };
}
