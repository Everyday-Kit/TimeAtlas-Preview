import type { Ports, Commands } from "./ports";
import { $, t, targetOf } from "./dom";
type CardDrag = {
  card: HTMLElement;
  pointer: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
  originalNodes: HTMLElement[];
  active: boolean;
  frame: number;
  lastTarget: HTMLElement | null;
};
type Removal = {
  card: HTMLElement;
  animation: Animation | null;
  timer: number;
};
export function mountCardInteractions(
  signal: AbortSignal,
  {
    state,
    actions,
    lockedShare,
    update,
    finishMotion,
    cardGrid,
    playing,
    reducedMotion,
    forgetCard,
    syncControls,
  }: Pick<Ports, "state" | "lockedShare" | "update" | "finishMotion"> &
    Commands<"preferences" | "reorder" | "setCities"> & {
      cardGrid: HTMLElement;
      playing: () => boolean;
      reducedMotion: () => boolean;
      forgetCard: (node: HTMLElement) => void;
      syncControls: () => void;
    },
) {
  let cardDrag: CardDrag | null = null,
    sortMode = false;
  let pendingRemoval: Removal | null = null;
  const reflowAnimations = new Set<Animation>();
  function cancelCardReflow() {
    for (const animation of reflowAnimations) animation.cancel();
    reflowAnimations.clear();
  }
  function reflowCards(
    before: Map<HTMLElement, DOMRect> | null,
    duration = 260,
  ) {
    if (!before || reducedMotion()) return;
    for (const [card, from] of before) {
      if (!card.isConnected || typeof card.animate !== "function") continue;
      const to = card.getBoundingClientRect(),
        dx = from.left - to.left,
        dy = from.top - to.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
      const animation = card.animate(
        [
          { transform: "translate3d(" + dx + "px," + dy + "px,0)" },
          { transform: "none" },
        ],
        { duration, easing: "cubic-bezier(.32,.1,.2,1)" },
      );
      reflowAnimations.add(animation);
      animation.finished.then(
        () => reflowAnimations.delete(animation),
        () => reflowAnimations.delete(animation),
      );
    }
  }
  function captureCards(exclude: HTMLElement | null = null) {
    return new Map(
      Array.from(cardGrid.querySelectorAll<HTMLElement>(":scope > .atlas-card"))
        .filter((card) => card !== exclude)
        .map((card) => [card, card.getBoundingClientRect()]),
    );
  }
  function completeCardRemoval(entry: Removal, animate = false) {
    if (pendingRemoval !== entry) return;
    pendingRemoval = null;
    clearTimeout(entry.timer);
    entry.animation?.cancel();
    const a = entry.card;
    const remaining = Array.from(
      cardGrid.querySelectorAll<HTMLElement>(":scope > .atlas-card"),
    ).filter((card) => card !== a);
    const before = animate
      ? new Map(remaining.map((card) => [card, card.getBoundingClientRect()]))
      : null;
    a.remove();
    if (!before) return;
    reflowCards(before);
  }
  function finishCardRemovals() {
    if (pendingRemoval) completeCardRemoval(pendingRemoval);
    cancelCardReflow();
  }
  function removeCityCard(id: string, card: HTMLElement) {
    if (
      lockedShare ||
      sortMode ||
      id === state.home ||
      !state.others.includes(id)
    )
      return;
    finishCardRemovals();
    // Persist immediately; animation is only presentation, never the deletion itself.
    actions.setCities(state.others.filter((v) => v !== id));
    forgetCard(card);
    if (card.contains(document.activeElement)) {
      const next = card.nextElementSibling || card.previousElementSibling;
      (next?.querySelector<HTMLElement>(".edit") || $("add")).focus({
        preventScroll: true,
      });
    }
    if (reducedMotion() || typeof card.animate !== "function") {
      card.remove();
      update();
      return;
    }
    card.classList.add("atlas-removing");
    card.inert = true;
    card.setAttribute("aria-hidden", "true");
    const entry: Removal = { card, animation: null, timer: 0 };
    pendingRemoval = entry;
    const finish = () => completeCardRemoval(entry, !reducedMotion());
    try {
      entry.animation = card.animate(
        [
          { opacity: 1, transform: "scale(1) translateY(0)" },
          { opacity: 0, transform: "scale(.86) translateY(-10px)" },
        ],
        {
          duration: 170,
          easing: "cubic-bezier(.32,.1,.2,1)",
          fill: "forwards",
        },
      );
      entry.animation.finished.then(finish, () => {});
      entry.timer = window.setTimeout(finish, 220);
    } catch {
      completeCardRemoval(entry, false);
    }
    update();
  }

  function syncCompactView() {
    cardGrid.classList.toggle("atlas-compact", state.compact);
    $("compact").setAttribute("aria-pressed", String(!state.compact));
    $("compact").title = state.compact
      ? t("Expand Cards", "展开卡片")
      : t("Compress Cards", "压缩卡片");
  }
  $("compact").onclick = () => {
    finishCardRemovals();
    if (!playing()) finishMotion();
    actions.preferences({ compact: !state.compact });
    syncCompactView();
    update();
  };
  function setSortMode(on: boolean) {
    if (lockedShare) on = false;
    finishCardRemovals();
    stopCardDrag(true);
    sortMode = on;
    cardGrid.classList.toggle("atlas-sort-mode", on);
    $("sort-label").textContent = on ? t("Done", "完成") : t("Sort", "排序");
    $("sort").classList.toggle("primary", on);
    $("sort").setAttribute("aria-pressed", String(on));
    for (const id of [
      "settings",
      "compact",
      "share",
      "add",
      "groups-toggle",
      "group-select",
      "group-manage",
      "profiles-open",
      "meeting-open",
    ] as const)
      $(id).disabled = on;
    for (const b of $("group-tabs").querySelectorAll<HTMLButtonElement>(
      "button",
    ))
      b.disabled = on;
    syncControls();
  }
  function stopCardDrag(commit = false) {
    if (!cardDrag) return;
    const d = cardDrag;
    cardDrag = null;
    const before =
      d.active && !reducedMotion() && !document.hidden ? captureCards() : null;
    cancelCardReflow();
    if (d.frame) cancelAnimationFrame(d.frame);
    if (cardGrid.hasPointerCapture(d.pointer))
      cardGrid.releasePointerCapture(d.pointer);
    d.card.classList.remove("atlas-dragging");
    d.card.style.transform = "";
    d.card.style.zIndex = "";
    if (!commit) {
      for (const card of d.originalNodes) cardGrid.append(card);
      reflowCards(before);
      return;
    }
    const order = Array.from(
      cardGrid.querySelectorAll<HTMLElement>(":scope > .atlas-card"),
    )
      .map((el) => el.dataset.cityId!)
      .filter((id) => id !== state.home);
    actions.reorder(order);
    reflowCards(before);
  }
  function positionCard(d: CardDrag) {
    d.card.style.transform = "";
    const rect = d.card.getBoundingClientRect();
    d.card.style.transform =
      "translate3d(" +
      (d.x - d.offsetX - rect.left) +
      "px," +
      (d.y - d.offsetY - rect.top) +
      "px,0)";
  }
  function moveCardFrame() {
    const d = cardDrag;
    if (!d || !d.active) return;
    const dockTop = $("ruler")
      .closest<HTMLElement>(".atlas-dock")!
      .getBoundingClientRect().top;
    if (d.y < 70) window.scrollBy(0, -Math.min(18, (70 - d.y) / 3));
    else if (d.y > dockTop - 60)
      window.scrollBy(0, Math.min(18, (d.y - dockTop + 60) / 3));
    // Hit-test the stable grid layout, not the moving visual animation.
    const grid = cardGrid.getBoundingClientRect();
    const target = Array.from(
      cardGrid.querySelectorAll<HTMLElement>(":scope > .atlas-card"),
    ).find(
      (card) =>
        card !== d.card &&
        d.x >= grid.left + card.offsetLeft &&
        d.x < grid.left + card.offsetLeft + card.offsetWidth &&
        d.y >= grid.top + card.offsetTop &&
        d.y < grid.top + card.offsetTop + card.offsetHeight,
    );
    if (
      target &&
      target !== d.card &&
      target.parentElement === cardGrid &&
      target.dataset.cityId !== state.home &&
      target !== d.lastTarget
    ) {
      const nodes = Array.from(
          cardGrid.querySelectorAll<HTMLElement>(":scope > .atlas-card"),
        ),
        from = nodes.indexOf(d.card),
        to = nodes.indexOf(target);
      const before = captureCards(d.card);
      cancelCardReflow();
      if (from < to) target.after(d.card);
      else target.before(d.card);
      reflowCards(before, 220);
      d.lastTarget = target;
    } else if (!target || target === d.card) d.lastTarget = null;
    positionCard(d);
    d.frame = requestAnimationFrame(moveCardFrame);
  }
  cardGrid.addEventListener(
    "pointerdown",
    (e) => {
      const card = targetOf(e).closest<HTMLElement>(".atlas-card");
      if (
        !sortMode ||
        !card ||
        card.dataset.cityId === state.home ||
        e.button !== 0 ||
        e.isPrimary === false ||
        cardDrag
      )
        return;
      e.preventDefault();
      cancelCardReflow();
      const rect = card.getBoundingClientRect();
      cardDrag = {
        card,
        pointer: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
        offsetX: e.clientX - rect.left,
        offsetY: e.clientY - rect.top,
        originalNodes: Array.from(
          cardGrid.querySelectorAll<HTMLElement>(":scope > .atlas-card"),
        ),
        active: false,
        frame: 0,
        lastTarget: null,
      };
      cardGrid.setPointerCapture(e.pointerId);
    },
    { signal },
  );
  cardGrid.addEventListener(
    "pointermove",
    (e) => {
      const d = cardDrag;
      if (!d || d.pointer !== e.pointerId) return;
      d.x = e.clientX;
      d.y = e.clientY;
      if (!d.active && Math.hypot(d.x - d.startX, d.y - d.startY) < 5) return;
      if (!d.active) {
        d.active = true;
        d.card.classList.add("atlas-dragging");
        d.card.style.zIndex = "5";
        positionCard(d);
        d.frame = requestAnimationFrame(moveCardFrame);
      }
    },
    { signal },
  );
  cardGrid.addEventListener(
    "pointerup",
    (e) => {
      if (cardDrag?.pointer === e.pointerId) stopCardDrag(true);
    },
    { signal },
  );
  for (const event of ["pointercancel", "lostpointercapture"] as const)
    cardGrid.addEventListener(
      event,
      (e) => {
        if (cardDrag?.pointer === e.pointerId) stopCardDrag();
      },
      { signal },
    );
  cardGrid.addEventListener(
    "keydown",
    (e) => {
      if (!sortMode) return;
      if (e.key === "Escape") {
        setSortMode(false);
        return;
      }
      const card = targetOf(e).closest<HTMLElement>(".atlas-movable");
      if (
        !card ||
        !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)
      )
        return;
      e.preventDefault();
      const i = state.others.indexOf(card.dataset.cityId!),
        next = i + (e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 1);
      if (i < 0 || next < 0 || next >= state.others.length) return;
      const target = Array.from(
        cardGrid.querySelectorAll<HTMLElement>(":scope > .atlas-card"),
      ).find((el) => el.dataset.cityId === state.others[next]);
      const before = captureCards();
      cancelCardReflow();
      if (!target) return;
      if (next < i) target.before(card);
      else target.after(card);
      reflowCards(before, 220);
      const order = [...state.others];
      [order[i], order[next]] = [order[next]!, order[i]!];
      actions.reorder(order);
      card.focus({ preventScroll: true });
    },
    { signal },
  );
  $("sort").onclick = () => setSortMode(!sortMode);
  return {
    sorting: () => sortMode,
    syncCompactView,
    finishCardRemovals,
    removeCityCard,
    stopCardDrag,
  };
}
