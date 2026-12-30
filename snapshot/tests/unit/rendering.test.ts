import test from "node:test";
import assert from "node:assert/strict";
import { createRenderScheduler } from "../../src/services/render-scheduler";
import {
  createTimeController,
  firstInstant,
  lastInstant,
} from "../../src/services/time-controller";

test("paint once at the latest instant, detach closed views, cancel when hidden or disposed", () => {
  const ac = new AbortController(),
    pending = new Map<number, FrameRequestCallback>();
  let ms = 10,
    seq = 0;
  const visibility = { hidden: false };
  Object.assign(globalThis, {
    document: visibility,
    requestAnimationFrame: (cb: FrameRequestCallback) => {
      pending.set(++seq, cb);
      return seq;
    },
    cancelAnimationFrame: (id: number) => pending.delete(id),
  });
  function flush() {
    assert.equal(pending.size, 1);
    const first = pending.entries().next().value!;
    pending.delete(first[0]);
    first[1](0);
  }
  const r = createRenderScheduler(ac.signal, () => ms);
  const paints: number[] = [],
    renders: boolean[] = [];
  r.subscribe((settled) => renders.push(settled));
  const off = r.onFrame((at) => paints.push(at));
  r.update(false);
  ms = 20;
  r.update();
  assert.deepEqual(renders, [false, true]);
  flush();
  assert.deepEqual(paints, [20]);
  r.request();
  visibility.hidden = true;
  flush();
  r.request();
  assert.equal(pending.size, 0);
  visibility.hidden = false;
  r.request();
  off();
  flush();
  assert.deepEqual(paints, [20]);
  r.onFrame((at) => paints.push(at));
  r.request();
  ac.abort();
  r.update();
  assert.equal(pending.size, 0);
  assert.deepEqual(renders, [false, true]);
});
test("drag clamps without persisting, selection rejects invalid times and locked links ignore commands", () => {
  const state = { instant: 100, live: true, step: 1 };
  let saves = 0;
  const controller = (locked: boolean) =>
    createTimeController(
      state,
      locked,
      () => state.instant,
      () => saves++,
      () => {},
      () => {},
    );
  const t = controller(false);
  t.preview(firstInstant - 1);
  assert.equal(state.instant, firstInstant);
  t.preview(lastInstant + 1);
  assert.equal(state.instant, lastInstant);
  t.select(NaN);
  t.select(firstInstant - 1);
  assert.equal(saves, 0);
  t.select(456);
  assert.equal(saves, 1);
  const view = controller(true);
  view.select(123);
  view.now();
  view.preview(123);
  view.play();
  assert.deepEqual(state, { instant: 456, live: false, step: 1 });
  assert.equal(saves, 1);
});
