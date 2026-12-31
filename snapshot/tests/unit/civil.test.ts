import test from "node:test";
import assert from "node:assert/strict";
import {
  changes,
  bounds,
  rule,
  resolve,
  stateAt,
  zoneNames,
} from "../../src/domain/civil";
test("pinned seasonal flags, political changes, exact boundaries, gap and fold", () => {
  const events = (zone: string, y = 2026) => changes({ zone }, ...bounds(y));
  const ny = { zone: "US/Eastern" };
  assert.equal(resolve(ny, "2026-03-08T02:30").length, 0);
  assert.equal(resolve(ny, "2026-11-01T01:30").length, 2);
  assert.equal(events("Europe/Dublin")[0]!.kind, "end");
  assert.deepEqual(events("Africa/Casablanca").map(e=>e.kind),["start","end","adjustment"]);
  assert.equal(events("Asia/Almaty", 2024)[0]!.kind, "adjustment");
  assert.equal(events("Australia/Lord_Howe")[0]!.delta, -30);
  assert.equal(stateAt({ zone: "Australia/Sydney" }, Date.UTC(2026, 0)), "dst");
  assert.equal(stateAt(ny, Date.UTC(2010, 0)), "unknown");
  for (const zone of zoneNames)
    for (const e of events(zone)) {
      assert.deepEqual(rule({ zone }, e.at - 1), e.before);
      assert.deepEqual(rule({ zone }, e.at), e.after);
    }
});
