import test from "node:test";
import assert from "node:assert/strict";
import { requests } from "../../src/services/requests";
test("shared tasks, progress replay, stale id, last unsubscribe and bounded cache", () => {
  const get = requests<number>(1),
    received: number[] = [];
  let starts = 0,
    cancels = 0,
    send!: (value: number, done: boolean) => void;
  const start: Parameters<typeof get>[1] = (id, emit) => {
    starts++;
    send = (v, d) => emit(id, v, d);
    emit(id + 1, 100, true);
    emit(id, 1, false);
    return () => cancels++;
  };
  const a = get("a", start, (v) => received.push(+v)),
    old = send;
  const b = get("a", start, (v) => received.push(+v));
  a();
  assert.equal(cancels, 0);
  b();
  assert.equal(cancels, 1);
  get("a", start, (v) => received.push(+v));
  old(99, true);
  send(3, true);
  get("a", start, (v) => received.push(+v));
  assert.equal(starts, 2);
  assert.deepEqual(received, [1, 1, 1, 3, 3]);
  get("b", start, () => {});
  send(4, true);
  get("a", start, () => {});
  assert.equal(starts, 4);
});
