import { targetOf } from "./dom";

const width = 76;
type Swipe = {
  card: HTMLElement;
  pointer: number;
  x: number;
  y: number;
  active: boolean;
};

export function mountCardSwipe(
  grid: HTMLElement,
  signal: AbortSignal,
  sorting: () => boolean,
  hold: (card: HTMLElement, e: PointerEvent) => void,
  move: (id: string, last: boolean) => void,
  remove: (id: string) => void,
) {
  let gesture: Swipe | null = null;
  let revealed: HTMLElement | null = null;
  let timer = 0,
    side = 0;
  let suppressClick = false;
  grid.style.setProperty("--delete-width", width + "px");

  function reveal(card: HTMLElement | null, show: boolean) {
    if (!card) return;
    card.classList.toggle("atlas-revealed", show);
    card.classList.toggle("atlas-order-open", show && side > 0);
    card.querySelector<HTMLElement>(".atlas-swipe-delete")!.inert =
      !show || side > 0;
    card.querySelector<HTMLElement>(".atlas-order")!.inert = !show || side < 0;
  }
  function settle(open: HTMLElement | null) {
    clearTimeout(timer);
    const current = gesture;
    gesture = null;
    if (current) {
      current.card.classList.remove("atlas-swiping");
      current.card.style.removeProperty("--swipe-x");
      if (grid.hasPointerCapture(current.pointer))
        grid.releasePointerCapture(current.pointer);
    }
    if (revealed !== open) {
      reveal(revealed, false);
      revealed = open;
      reveal(revealed, true);
    }
  }
  function close() {
    if (gesture || revealed) settle(null);
  }
  const capture = { signal, capture: true };
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!e.isPrimary || e.button !== 0 || sorting()) return;
      suppressClick = false;
      const target = targetOf(e);
      const card = target.closest<HTMLElement>(".atlas-swipeable");
      if (gesture || card !== revealed) close();
      if (card?.parentElement !== grid) return;
      if (
        target.closest(".atlas-order,.atlas-swipe-delete,.atlas-countdown") ||
        (e.pointerType === "touch" && e.clientX < 16)
      )
        return;
      if (!revealed)
        timer = window.setTimeout(() => {
          if (
            !gesture ||
            gesture.active ||
            !card.isConnected ||
            document.querySelector("dialog[open]")
          )
            return;
          close();
          suppressClick = true;
          hold(card, e);
        }, 420);
      gesture = {
        card,
        pointer: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        active: false,
      };
    },
    capture,
  );

  // Native pan-y stays available until a clearly horizontal drag wins.
  document.addEventListener(
    "pointermove",
    (e) => {
      const d = gesture;
      if (!d || e.pointerId !== d.pointer) return;
      const dx = e.clientX - d.x,
        dy = e.clientY - d.y;
      if (!d.active) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return;
        clearTimeout(timer);
        suppressClick = true;
        if (Math.abs(dx) < Math.abs(dy) * 1.3) return close();
        d.active = true;
        d.card.classList.add("atlas-swiping");
        grid.setPointerCapture(e.pointerId);
      }
      if (!revealed) side = Math.sign(dx);
      const distance = (revealed ? width : 0) + dx * side;
      d.card.style.setProperty(
        "--swipe-x",
        side * Math.min(width, Math.max(0, distance)) + "px",
      );
    },
    { signal, passive: true },
  );
  document.addEventListener(
    "pointerup",
    (e) => {
      const d = gesture;
      if (!d || d.pointer !== e.pointerId) return;
      if (!d.active) return settle(revealed);
      const dx = e.clientX - d.x;
      settle((revealed ? dx * side > -34 : Math.abs(dx) >= 34) ? d.card : null);
    },
    capture,
  );
  for (const type of ["pointercancel", "lostpointercapture"] as const) {
    document.addEventListener(
      type,
      (e) => {
        // Touch can lose its implicit capture when it transfers to the grid.
        if (
          gesture?.pointer === e.pointerId &&
          (type === "pointercancel" || e.target === grid)
        )
          close();
      },
      capture,
    );
  }
  document.addEventListener(
    "click",
    (e) => {
      if (suppressClick && e.detail && grid.contains(targetOf(e))) {
        suppressClick = false;
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (!revealed) return;
      const action = targetOf(e).closest<HTMLElement>(
        ".atlas-swipe-delete,[data-edge]",
      );
      const card = revealed;
      close();
      if (action && card.contains(action)) {
        card
          .querySelector<HTMLElement>(".atlas-city-details-trigger")
          ?.focus({ preventScroll: true });
        if (action.dataset.edge)
          move(card.dataset.cityId!, action.dataset.edge === "last");
        else remove(card.dataset.cityId!);
      }
    },
    capture,
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape") close();
    },
    { signal },
  );
  window.addEventListener("scroll", close, { signal, passive: true });
  window.addEventListener("blur", close, { signal });
  signal.addEventListener("abort", close, { once: true });
  return close;
}
