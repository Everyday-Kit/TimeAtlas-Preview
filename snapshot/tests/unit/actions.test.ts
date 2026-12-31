import test from "node:test";
import assert from "node:assert/strict";
import type { State, Config } from "../../src/domain/types";
import { createActions } from "../../src/state/actions";
import { defaultProfile, migrate } from "../../src/domain/planner";

function session(mode: "local" | "locked" | "shared" = "local") {
  const defaults: Config = {
    home: "london",
    homeMode: "manual",
    others: ["tokyo", "sydney"],
    step: 30,
    format: 24,
    dst: true,
    offsetMode: "home",
    compact: true,
    dockCollapsed: false,
    showWork: false,
    showDst: true,
    showSolar: true,
    showPhase: false,
    animateSky: true,
    profiles: {},
    typography: "modern",
  };
  const state: State = {
    ...structuredClone(defaults),
    ...migrate(defaults),
    instant: 42,
    live: false,
  };
  const writes: State[] = [],
    errors: boolean[] = [];
  let blocked = false;
  const actions = createActions(state, {
    defaults,
    hasCity: (id) => ["london", "tokyo", "sydney"].includes(id),
    browserHomeId: () => "sydney",
    instant: () => state.instant,
    locked: mode === "locked",
    write:
      mode === "local"
        ? (json) => {
            if (blocked) throw Error("quota");
            writes.push(JSON.parse(json));
          }
        : null,
    storageStatus: (failed) => errors.push(failed),
  });
  return {
    actions,
    state,
    writes,
    errors,
    block: (value: boolean) => {
      blocked = value;
    },
  };
}

test("city edits normalize IDs and commit valid permutations only", () => {
  const { state, actions, writes } = session();
  actions.setCities(["tokyo", "london", "missing", "sydney", "tokyo"]);
  actions.reorder(["tokyo", "tokyo"]);
  actions.reorder(["london", "sydney"]);
  actions.reorder(["tokyo"]);
  assert.equal(writes.length, 1);
  actions.reorder(["sydney", "tokyo"]);
  assert.deepEqual(writes.at(-1)?.groups[0]?.config.others, [
    "sydney",
    "tokyo",
  ]);
  actions.setHome("sydney", "manual");
  assert.deepEqual(state.others, ["tokyo"]);
  assert.deepEqual(writes.at(-1), state);
});
test("group switching isolates profiles, applies browser home and protects the last group", () => {
  const { state, actions, writes } = session();
  actions.profile("london", { ...defaultProfile(), note: "Original" });
  actions.addGroup("Copy", "default");
  const copy = state.activeGroup;
  actions.profile("london", { ...defaultProfile(), note: "Changed" });
  actions.renameGroup(copy, "Team");
  actions.switchGroup("default");
  assert.equal(state.profiles.london?.note, "Original");
  actions.addGroup("Empty");
  assert.deepEqual(state.others, []);
  assert.deepEqual(state.profiles, {});
  actions.switchGroup(copy);
  assert.equal(state.profiles.london?.note, "Changed");
  actions.setHome("tokyo", "browser");
  actions.switchGroup("default");
  actions.switchGroup(copy);
  assert.equal(state.home, "sydney");
  assert.deepEqual(state.others, []);
  actions.deleteGroup(copy);
  assert.equal(state.activeGroup, "default");
  actions.reset(new Set(["groups", "notes"]));
  actions.deleteGroup("default");
  assert.equal(state.groups.length, 1);
  assert.equal(state.profiles.london?.note, "");
  assert.deepEqual(writes.at(-1), JSON.parse(JSON.stringify(state)));
});
test("failed restore is atomic and ordinary edits remain usable without storage", () => {
  const { state, actions, writes, block, errors } = session();
  const backup = migrate({ ...state, format: 12 });
  const original = structuredClone(state);
  block(true);
  assert.equal(actions.restore(backup), false);
  assert.deepEqual(state, original);
  actions.preferences({ showPhase: true });
  assert.equal(state.showPhase, true);
  assert.deepEqual(errors, [true]);
  block(false);
  assert.ok(actions.restore(backup));
  assert.equal(state.format, 12);
  assert.deepEqual(writes, [state]);
  assert.deepEqual(errors, [true, false]);
});
test("locked shares reject time and city changes, shared sessions never save or restore", () => {
  const { state, actions } = session("locked");
  const before = structuredClone(state);
  actions.preferences({ dst: false, format: 12 });
  actions.setHome("tokyo", "manual");
  actions.setCities([]);
  actions.addGroup("private");
  actions
    .timeline(
      () => {},
      () => {},
    )
    .select(123);
  assert.deepEqual(state, before);
  const shared = session("shared");
  shared.actions.preferences({ compact: false });
  assert.equal(shared.state.compact, false);
  assert.equal(shared.actions.restore(migrate(before)), false);
  assert.deepEqual(shared.errors, []);
});
test("timeline previews skip writes, selection uses the same persistence path", () => {
  const { actions, writes } = session();
  const time = actions.timeline(
    () => {},
    () => {},
  );
  time.preview(200);
  assert.equal(writes.length, 0);
  time.select(300);
  assert.equal(writes.length, 1);
  assert.equal(writes[0]?.instant, 300);
});

test("card replacement commits one group snapshot or leaves it unchanged", () => {
  const { state, actions, writes } = session();
  const profile = { ...defaultProfile(), note: "Paris team" };
  const initial = structuredClone(state);
  for (const [group, from, to] of [
    ["other", "tokyo", "london"],
    ["default", "tokyo", "sydney"],
    ["default", "tokyo", "london"],
    ["default", "london", "tokyo"],
    ["default", "tokyo", "unknown"],
  ] as const)
    assert.equal(actions.saveCard(group, from, to, null, profile), false);
  assert.deepEqual(state, initial);
  assert.equal(writes.length, 0);
  actions.setCities(["tokyo"]);
  assert.equal(
    actions.saveCard("default", "tokyo", "sydney", null, profile),
    true,
  );
  assert.equal(writes.length, 2);
  assert.deepEqual(writes[1]?.groups[0]?.config.others, ["sydney"]);
  assert.equal(writes[1]?.profiles.sydney?.note, profile.note);
  assert.equal(state.instant, initial.instant);
  assert.equal(
    actions.saveCard("default", "london", "sydney", "manual", profile),
    true,
  );
  assert.deepEqual(state.others, []);
  assert.equal(state.home, "sydney");
});

test("calendars survive switching, replacing, removing and re-adding a city", () => {
  const { actions, state, writes } = session();
  const cal = {
    holidays: true,
    adjustments: true,
    entries: [
      {
        id: "leave",
        start: "2027-01-06",
        end: "2027-01-06",
        type: "off" as const,
        name: "Personal",
      },
    ],
  };
  assert.ok(
    actions.saveCard("default", "tokyo", "tokyo", null, defaultProfile(), cal),
  );
  actions.addGroup("Other", "default");
  assert.equal(state.calendars?.tokyo, cal);
  actions.setCities([]);
  actions.setCities(["tokyo"]);
  actions.switchGroup("default");
  actions.setCities(["tokyo"]);
  assert.ok(
    actions.saveCard("default", "tokyo", "sydney", null, defaultProfile()),
  );
  assert.equal(state.calendars?.sydney, undefined);
  actions.setCities(["tokyo"]);
  assert.deepEqual(writes.at(-1)?.calendars?.tokyo, cal);
});
