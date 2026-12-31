import { Viewport } from "../domain/projection";
import type { Site } from "../domain/types";
import { t } from "./dom";
export function mapInput(
  panel: HTMLElement,
  canvas: HTMLCanvasElement,
  request: () => void,
  choose: (p: Site) => void,
) {
  const view = new Viewport();
  const controls = panel.querySelector<HTMLElement>(".map-tools")!;
  const buttons = Array.from(controls.querySelectorAll("button"));
  function sync() {
    canvas.style.touchAction = view.zoom === 1 ? "pan-y" : "none";
    buttons[0]!.disabled = view.zoom >= 8;
    buttons[1]!.disabled = view.zoom === 1;
    buttons[2]!.title = t("Reset View", "重置视图") + " · " + view.zoom + "×";
    buttons[2]!.setAttribute("aria-description", t("Current Zoom: ", "当前缩放：") + view.zoom + "×");
    request();
  }
  function labels() {
    [
      t("Zoom In", "放大"),
      t("Zoom Out", "缩小"),
      t("Reset View", "重置视图"),
    ].forEach((label, i) => {
      buttons[i]!.setAttribute("aria-label", label);
      buttons[i]!.title = i === 2 ? label + " · " + view.zoom + "×" : label;
    });
    buttons[2]!.setAttribute("aria-description", t("Current Zoom: ", "当前缩放：") + view.zoom + "×");
  }
  function zoom(f: number) {
    view.move(0, 0, view.zoom * f);
    sync();
  }
  buttons[0]!.onclick = () => zoom(2);
  buttons[1]!.onclick = () => zoom(0.5);
  buttons[2]!.onclick = () => {
    view.reset();
    sync();
  };
  canvas.tabIndex = 0;
  canvas.onkeydown = (e) => {
    const step = 0.08 / view.zoom;
    switch (e.key) {
      case "+":
      case "=":
        zoom(2);
        break;
      case "-":
        zoom(0.5);
        break;
      case "Home":
        view.reset();
        break;
      case "ArrowLeft":
        view.move(-step, 0);
        break;
      case "ArrowRight":
        view.move(step, 0);
        break;
      case "ArrowUp":
        view.move(0, -step);
        break;
      case "ArrowDown":
        view.move(0, step);
        break;
      case "Enter":
      case " ":
        choose(view.at(0.5, 0.5));
        break;
      default:
        return;
    }
    e.preventDefault();
    sync();
  };
  let drag: { id: number; x: number; y: number; moving: boolean } | undefined;
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moving: false };
  };
  canvas.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = drag.x - e.clientX,
      dy = drag.y - e.clientY;
    if (!drag.moving && Math.hypot(dx, dy) < 5) return;
    drag.moving = true;
    drag.x = e.clientX;
    drag.y = e.clientY;
    view.move(
      dx / canvas.clientWidth / view.zoom,
      dy / canvas.clientHeight / view.zoom,
    );
    request();
  };
  canvas.onpointerup = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const rect = canvas.getBoundingClientRect();
    if (!drag.moving)
      choose(
        view.at(
          (e.clientX - rect.left) / rect.width,
          (e.clientY - rect.top) / rect.height,
        ),
      );
    drag = undefined;
  };
  canvas.onpointercancel = canvas.onlostpointercapture = () => {
    drag = undefined;
  };
  sync();
  labels();
  return { view, labels };
}
