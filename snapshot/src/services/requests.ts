// One producer per key. Only the last subscriber may cancel the computation.
export function requests<T>(limit: number) {
  type Listener = (value: T | Error, complete: boolean) => void;
  type Job = {
    id: number;
    listeners: Set<Listener>;
    cancel: () => void;
    last?: T;
  };
  const active = new Map<string, Job>(),
    ready = new Map<string, T>();
  let serial = 0;
  return (
    key: string,
    start: (
      id: number,
      emit: (id: number, data: T | Error, complete: boolean) => void,
    ) => () => void,
    receive: Listener,
  ) => {
    if (ready.has(key)) {
      const data = ready.get(key)!;
      ready.delete(key);
      ready.set(key, data);
      receive(data, true);
      return () => {};
    }
    let job = active.get(key);
    if (!job) {
      const current: Job = {
        id: ++serial,
        listeners: new Set([receive]),
        cancel: () => {},
      };
      active.set(key, current);
      const emit = (id: number, data: T | Error, complete: boolean) => {
        if (id !== current.id || active.get(key) !== current) return;
        if (complete) active.delete(key);
        if (!(data instanceof Error)) {
          current.last = data;
          if (complete) {
            ready.set(key, data);
            if (ready.size > limit) ready.delete(ready.keys().next().value!);
          }
        }
        for (const fn of current.listeners) fn(data, complete);
      };
      try {
        current.cancel = start(current.id, emit);
      } catch (e) {
        emit(current.id, new Error(String(e)), true);
      }
      job = current;
    } else {
      job.listeners.add(receive);
      if (job.last !== undefined) receive(job.last, false);
    }
    return () => {
      job.listeners.delete(receive);
      if (!job.listeners.size && active.get(key) === job) {
        active.delete(key);
        job.cancel();
      }
    };
  };
}
