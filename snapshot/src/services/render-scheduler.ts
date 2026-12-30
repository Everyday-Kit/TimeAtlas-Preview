// Commands update accessible controls immediately. Expensive visual subscribers
// receive the latest instant together, once per animation frame.
export function createRenderScheduler(
  signal: AbortSignal,
  instant: () => number,
) {
  type Paint = (ms: number) => void;
  const paints = new Set<Paint>();
  const listeners = new Set<(settled: boolean) => void>();
  let frame: number | null = null;
  function request() {
    if (signal.aborted || document.hidden || frame !== null || !paints.size)
      return;
    frame = requestAnimationFrame(() => {
      frame = null;
      if (document.hidden) return;
      const ms = instant();
      for (const paint of paints) paint(ms);
    });
  }
  function subscribe(listener: (settled: boolean) => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }
  function onFrame(paint: Paint) {
    paints.add(paint);
    return () => paints.delete(paint);
  }
  function update(settled = true) {
    for (const listener of listeners) listener(settled);
    request();
  }
  signal.addEventListener(
    "abort",
    () => {
      if (frame !== null) cancelAnimationFrame(frame);
      paints.clear();
      listeners.clear();
    },
    { once: true },
  );
  return { subscribe, onFrame, request, update };
}
export type RenderScheduler = ReturnType<typeof createRenderScheduler>;
