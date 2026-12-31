import type { Config, State, Profile, Groups, HasCity } from "../domain/types";
import * as G from "../domain/planner";
import { createTimeController } from "../services/time-controller";

type Preferences = Partial<
  Omit<Config, "home" | "homeMode" | "others" | "profiles">
>;
interface SessionOptions {
  defaults: Config;
  hasCity: HasCity;
  browserHomeId: (current: string) => string;
  instant: () => number;
  locked: boolean;
  write: ((serialized: string) => void) | null;
  storageStatus: (failed: boolean) => void;
}

export function normalizeCities(state: State, hasCity: HasCity) {
  state.others = [...new Set(state.others)].filter(
    (id) => typeof id === "string" && hasCity(id) && id !== state.home,
  );
}

// The backing state stays private to hydration, these commands and the timeline.
// Normal edits survive a storage failure in memory. Restore commits only after a successful write.
export function createActions(state: State, options: SessionOptions) {
  const {
    defaults,
    hasCity,
    browserHomeId,
    instant,
    locked,
    write,
    storageStatus,
  } = options;
  function save(next: State) {
    if (!write) return false;
    try {
      write(JSON.stringify(next));
    } catch {
      return false;
    }
    return true;
  }
  function persist() {
    G.syncGroup(state);
    if (write) storageStatus(!save(state));
  }
  function activate(id: string) {
    G.applyGroup(state, id);
    if (state.homeMode === "browser") {
      state.home = browserHomeId(state.home);
      normalizeCities(state, hasCity);
    }
  }
  function setCities(ids: readonly string[]) {
    if (locked) return;
    state.others = [...ids];
    normalizeCities(state, hasCity);
    persist();
  }
  function reorder(ids: readonly string[]) {
    if (
      locked ||
      ids.length !== state.others.length ||
      new Set(ids).size !== ids.length ||
      !ids.every((id) => state.others.includes(id))
    )
      return;
    state.others = [...ids];
    persist();
  }
  return {
    persist,
    timeline(update: (settled?: boolean) => void, paused: () => void) {
      return createTimeController(
        state,
        locked,
        instant,
        persist,
        update,
        paused,
      );
    },
    preferences(values: Preferences) {
      // Fixed links allow local layout changes, never a new time or offset convention.
      if (locked) {
        if (values.compact !== undefined) state.compact = values.compact;
        if (values.dockCollapsed !== undefined)
          state.dockCollapsed = values.dockCollapsed;
      } else Object.assign(state, values);
      persist();
    },
    setHome(id: string, mode: Config["homeMode"]) {
      if (locked || !hasCity(id)) return;
      state.home = id;
      state.homeMode = mode;
      normalizeCities(state, hasCity);
      persist();
    },
    setCities,
    reorder,
    saveCard(
      group: string,
      original: string,
      id: string,
      mode: Config["homeMode"] | null,
      profile: Profile,
      calendar?: import("../domain/calendar").Calendar,
    ) {
      if (locked || state.activeGroup !== group || !hasCity(id)) return false;
      if (mode !== null) {
        if (
          original !== state.home ||
          (mode === "browser" && browserHomeId(id) !== id)
        )
          return false;
        // Promoting a listed city to home removes its previous occurrence.
        state.home = id;
        state.homeMode = mode;
        normalizeCities(state, hasCity);
      } else {
        const index = state.others.indexOf(original);
        if (
          index < 0 ||
          id === state.home ||
          (original !== id && state.others.includes(id))
        )
          return false;
        state.others[index] = id;
      }
      state.profiles[id] = profile;
      if (calendar) (state.calendars ??= {})[id] = calendar;
      persist();
      return true;
    },
    profile(id: string, profile: Profile) {
      if (locked || !hasCity(id)) return;
      state.profiles[id] = profile;
      persist();
    },
    reset(selected: Set<string>) {
      if (locked) return;
      G.resetItems(state, defaults, selected);
      normalizeCities(state, hasCity);
      persist();
    },
    switchGroup(id: string) {
      if (
        locked ||
        id === state.activeGroup ||
        !state.groups.some((g) => g.id === id)
      )
        return;
      G.syncGroup(state);
      activate(id);
      persist();
    },
    renameGroup(id: string, label: string) {
      const g = state.groups.find((g) => g.id === id);
      if (locked || !g || !label.trim() || label.trim().length > 60) return;
      g.name = label.trim();
      persist();
    },
    addGroup(label: string, sourceId?: string) {
      if (
        locked ||
        state.groups.length >= 30 ||
        !label.trim() ||
        label.trim().length > 60
      )
        return;
      G.syncGroup(state);
      const source = state.groups.find((g) => g.id === sourceId);
      if (sourceId && !source) return;
      const config = G.snapshot(source?.config ?? state);
      if (!source) {
        config.others = [];
        config.profiles = {};
        config.showDst = true;
        config.showSolar = true;
        config.showPhase = false;
        config.animateSky = true;
      }
      const id =
        "g-" +
        Date.now().toString(36) +
        "-" +
        Math.random().toString(36).slice(2, 9);
      state.groups.push({ id, name: label.trim(), config });
      activate(id);
      persist();
    },
    deleteGroup(id: string) {
      if (locked || state.groups.length < 2) return;
      state.groups = state.groups.filter((g) => g.id !== id);
      if (state.activeGroup === id) activate(state.groups[0]!.id);
      persist();
    },
    restore(backup: Groups) {
      if (!write || locked) return false;
      const next = { ...state, ...backup };
      G.applyGroup(next, next.activeGroup);
      if (!save(next)) return false;
      Object.assign(state, next);
      storageStatus(false);
      return true;
    },
  };
}
