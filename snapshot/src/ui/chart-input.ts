// Capture only the primary gesture. A cancelled drag must not change the preview.
export function chartInput(
  chart: SVGSVGElement,
  signal: AbortSignal,
  pointer: (event: PointerEvent) => void,
  step: (delta: number) => void,
  page = 12,
) {
  let id: number | null = null;
  chart.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      id = e.pointerId;
      try {
        chart.setPointerCapture(id);
      } catch {
        /* synthetic events */
      }
      pointer(e);
    },
    { signal },
  );
  chart.addEventListener(
    "pointermove",
    (e) => {
      if (id === e.pointerId) pointer(e);
    },
    { signal },
  );
  for (const type of [
    "pointerup",
    "pointercancel",
    "lostpointercapture",
  ] as const)
    chart.addEventListener(
      type,
      (e) => {
        if (id === e.pointerId) {
          id = null;
          if (type === "pointerup") pointer(e);
        }
      },
      { signal },
    );
  const keys: Record<string, number> = {
    ArrowLeft: -1,
    ArrowDown: -1,
    ArrowRight: 1,
    ArrowUp: 1,
    PageUp: page,
    PageDown: -page,
    Home: -Infinity,
    End: Infinity,
  };
  chart.addEventListener(
    "keydown",
    (e) => {
      if (Object.hasOwn(keys, e.key)) {
        e.preventDefault();
        step(keys[e.key]!);
      }
    },
    { signal },
  );
  return () => {
    id = null;
  };
}
