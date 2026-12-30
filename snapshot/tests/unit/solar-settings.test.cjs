const test = require("node:test"),
  assert = require("node:assert/strict");
const G = require("../../src/domain/planner.ts"),
  has = (id) => ["london", "tokyo"].includes(id);
const old = {
  home: "london",
  others: ["tokyo"],
  step: 15,
  format: 12,
  dst: false,
  offsetMode: "utc",
  compact: false,
  dockCollapsed: true,
  showWork: true,
  showDst: false,
  animateSky: false,
  profiles: {},
  typography: "classic",
};
test("legacy snapshots, migration and schema 2 backups keep existing preferences", () => {
  const expected = {
    ...old,
    showSolar: true,
    showPhase: false,
    homeMode: "manual",
  };
  assert.deepEqual(G.snapshot(old), expected);
  assert.deepEqual(G.migrate(old).groups[0].config, expected);
  const backup = {
    groups: [{ id: "a", name: "A", config: old }],
    activeGroup: "a",
  };
  assert.deepEqual(
    G.snapshot(G.validateGroups(backup, has).groups[0].config),
    expected,
  );
  for (const value of [null, undefined, 1, 0, "false", {}, []]) {
    assert.throws(
      () => G.validateConfig({ ...old, showSolar: value }, has),
      /showSolar/,
    );
  }
});
test("group copies, switching, JSON round trip and appearance reset", () => {
  const s = G.migrate(old);
  G.applyGroup(s, "default");
  s.showSolar = false;
  G.syncGroup(s);
  s.groups.push({
    id: "copy",
    name: "Copy",
    config: G.snapshot(s.groups[0].config),
  });
  G.applyGroup(s, "copy");
  assert.equal(s.showSolar, false);
  G.resetItems(
    s,
    { ...old, showSolar: true, showPhase: false, homeMode: "manual" },
    new Set(["clock"]),
  );
  assert.equal(s.showSolar, false);
  G.resetItems(
    s,
    { ...old, showSolar: true, showPhase: false, homeMode: "manual" },
    new Set(["appearance"]),
  );
  G.syncGroup(s);
  const restored = G.validateGroups(JSON.parse(JSON.stringify(s)), has);
  for (const id of ["default", "copy", "default"]) {
    G.applyGroup(restored, id);
    assert.equal(restored.showSolar, id === "copy");
  }
});
