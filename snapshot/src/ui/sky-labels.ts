import type { Ports } from "./ports";
import * as E from "../domain/engine";
import type { Clock } from "../domain/types";
import * as AtlasAstro from "../domain/astronomy";
import { t, svg } from "./dom";
import * as AtlasSky from "../domain/sky";
const M = E.MIN;
export function diskIcon() {
  const icon = svg("svg", {
    class: "atlas-phase",
    viewBox: "-12 -12 24 24",
    "aria-hidden": "true",
  });
  icon.append(
    svg("circle", {
      r: 10,
      fill: "currentColor",
      "fill-opacity": 0.12,
      stroke: "currentColor",
      "stroke-width": 1.3,
    }),
    svg("path", { fill: "currentColor" }),
  );
  return icon;
}
export function drawDisk(
  icon: SVGElement,
  phase: AtlasAstro.Phase,
  angle: number,
) {
  const path = icon.lastElementChild!;
  const d = AtlasSky.disk(phase.light);
  if (d) path.setAttribute("d", d);
  else path.removeAttribute("d");
  path.setAttribute("transform", "rotate(" + angle + ")");
}
export function solarTime(
  at: number,
  c: Clock,
  clockLabel: Ports["clockLabel"],
) {
  return clockLabel(E.local(Math.round(at / M) * M, c, true));
}
export function civilTimeNote() {
  return t(
    "These times use local civil time. With DST off, your card may differ.",
    "这里显示当地实际民用时间，关闭夏令时后可能与卡片时间不同。",
  );
}
