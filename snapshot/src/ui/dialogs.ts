import { $, t, type DialogId } from "./dom";
// Shared, accessible placeholder for lazily loaded dialog content.
export function showDialogStatus(container: HTMLElement, kind: "loading" | "calculating" = "loading") {
  const status = document.createElement("div");
  status.className = "atlas-dialog-status";
  status.setAttribute("role", "status");
  status.textContent = kind === "loading"
    ? t("Loading…", "加载中…")
    : t("Calculating…", "计算中…");
  container.replaceChildren(status);
  return status;
}

export function mountDialogs(signal: AbortSignal) {
  /* Freeze the document even when a short modal has no scrollable content.
   Keep the lock across nested dialogs and restore the original viewport. */
  let modalScroll: { x: number; y: number; top: string; left: string } | null =
    null;
  function lockModalScroll() {
    if (modalScroll) return;
    const body = document.body;
    modalScroll = {
      x: window.scrollX,
      y: window.scrollY,
      top: body.style.top,
      left: body.style.left,
    };
    body.style.top = -modalScroll.y + "px";
    body.style.left = -modalScroll.x + "px";
    document.documentElement.classList.add("atlas-modal-open");
  }
  function unlockModalScroll() {
    if (!modalScroll || document.querySelector("dialog[open]")) return;
    const saved = modalScroll;
    modalScroll = null;
    const body = document.body;
    body.style.top = saved.top;
    body.style.left = saved.left;
    document.documentElement.classList.remove("atlas-modal-open");
    window.scrollTo({ left: saved.x, top: saved.y, behavior: "instant" });
  }
  document.addEventListener("close", unlockModalScroll, {
    signal,
    capture: true,
  });

  /* Focus the static heading before any native input can receive modal autofocus. */
  function openDialog(id: DialogId) {
    const dialog = $(id);
    if (dialog.open) return;
    const heading = dialog.querySelector("h2");
    lockModalScroll();
    try {
      dialog.showModal();
    } catch (error) {
      unlockModalScroll();
      throw error;
    }
    dialog.querySelector(".atlas-dialog-body")!.scrollTop = 0;
    heading!.focus({ preventScroll: true });
  }

  function bindClose(root: ParentNode) {
    for (const b of root.querySelectorAll<HTMLElement>("[data-dialog-close]")) {
      if (!b.firstElementChild)
        b.innerHTML =
          '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
      b.addEventListener("click", () => b.closest("dialog")!.close(), {
        signal,
      });
      const localize = () => {
        b.setAttribute("aria-label", t("Close", "关闭"));
        b.title = t("Close", "关闭");
      };
      localize();
      window.addEventListener("dwk-language", localize, { signal });
    }
  }
  bindClose(document);
  function insertDialogs(html: string) {
    const template = document.createElement("template");
    template.innerHTML = html;
    bindClose(template.content);
    document.body.append(template.content);
  }
  return { openDialog, insertDialogs };
}
