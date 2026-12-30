import * as E from "../domain/engine";
import * as P from "../domain/preferences";
import * as Z from "../data/zones";
import type { Clock, Metadata, Wall } from "../domain/types";
import type { CardRef } from "./sky";
import { CARD_MARKUP, renderLandmark } from "./card-layout";
import { qrcodegen } from "../vendor/qrcodegen";

export interface ShareImage {
  instant: number;
  clocks: readonly Clock[];
  home: string;
  duration: number | null;
  metadata: Metadata;
  dst: boolean;
  format: 12 | 24;
  chinese: boolean;
  showPhase: boolean;
  compact: boolean;
  qr: ReturnType<typeof qrcodegen.QrCode.encodeText>;
  artwork: (clock: Clock) => Promise<SVGSVGElement>;
  prepareAstronomy: () => Promise<void>;
  prepareCard: (ref: CardRef, instant: number) => void;
  addSolarRows: (slot: HTMLElement, c: Clock) => void;
  diskIcon: () => SVGElement;
}
const pad = (n: number) => String(n).padStart(2, "0");
const period = (p: Wall) => p.hour < 6 || p.hour >= 19 ? "night" : p.hour < 8 ? "dawn" : p.hour >= 17 ? "dusk" : "day";
const font = (ctx: CanvasRenderingContext2D, size: number, weight = 500) => {
  ctx.font = weight + " " + size + "px " + getComputedStyle(document.body).fontFamily;
};
function wrap(ctx: CanvasRenderingContext2D, value: string, width: number) {
  const lines: string[] = [];
  for (const paragraph of value.split("\n")) {
    let line = "";
    for (const character of paragraph) {
      if (line && ctx.measureText(line + character).width > width) { lines.push(line); line = ""; }
      line += character;
    }
    lines.push(line);
  }
  return lines;
}
function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
// Rasterize the actual SVG artwork, including the shared Sun/Moon positions.
// Do not use SVG foreignObject (unreliable on iOS), external screenshots or
// a second set of card positioning constants.
async function drawSvg(ctx: CanvasRenderingContext2D, original: SVGSVGElement, base: DOMRect) {
  const rect = original.getBoundingClientRect(), rootStyle = getComputedStyle(original);
  if (!rect.width || !rect.height || rootStyle.display === "none") return;
  const clone = original.cloneNode(true) as SVGSVGElement;
  const originals = [original, ...original.querySelectorAll<SVGElement>("*")];
  const copies = [clone, ...clone.querySelectorAll<SVGElement>("*")];
  originals.forEach((node, i) => {
    const style = getComputedStyle(node), target = copies[i]!;
    for (const key of ["display", "visibility", "color", "fill", "fill-opacity", "stroke", "stroke-opacity", "stroke-width", "stroke-linecap", "stroke-linejoin", "opacity"]) {
      const value = style.getPropertyValue(key);
      if (value && !value.includes("url(")) target.style.setProperty(key, value);
    }
    if (node.classList.contains("atlas-celestial-offset")) {
      target.style.transform = style.transform;
    }
  });
  clone.style.removeProperty("position");
  clone.style.removeProperty("width"); clone.style.removeProperty("height");
  clone.style.opacity = "1";
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(rect.width)); clone.setAttribute("height", String(rect.height));
  const pic = new Image();
  pic.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(clone));
  await pic.decode();
  ctx.save();
  ctx.globalAlpha = Number(rootStyle.opacity) || 0;
  ctx.drawImage(pic, rect.left - base.left, rect.top - base.top, rect.width, rect.height);
  ctx.restore();
}

// Read the DOM layout of the same text nodes that the browser lays out.
// Split only at actual line boundaries so long city names wrap as on screen.
function drawText(ctx: CanvasRenderingContext2D, el: HTMLElement, base: DOMRect) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || parent.closest("svg") || !node.textContent?.trim()) continue;
    if (parent.closest("[hidden]") || !parent.getClientRects().length) continue;
    const style = getComputedStyle(parent);
    if (style.visibility === "hidden" || style.display === "none") continue;
    const value = node.textContent, range = document.createRange();
    ctx.font = style.fontStyle + " " + style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
    ctx.fillStyle = style.color;
    ctx.textBaseline = "alphabetic";
    let line = "", left = 0, top = 0, height = 0;
    const flush = () => {
      if (!line.trim()) return;
      const metrics = ctx.measureText(line);
      const asc = metrics.fontBoundingBoxAscent ?? parseFloat(style.fontSize) * .8;
      const desc = metrics.fontBoundingBoxDescent ?? parseFloat(style.fontSize) * .2;
      const x = left - base.left, y = top - base.top + (height - asc - desc) / 2 + asc;
      if (parent.closest(".atlas-landmark") || (el.parentElement?.classList.contains("atlas-compact") && parent.closest(".atlas-card-top"))) {
        ctx.save();
        ctx.strokeStyle = getComputedStyle(el).backgroundColor;
        ctx.lineWidth = 2;
        ctx.lineJoin = "round";
        ctx.strokeText(line, x, y);
        ctx.restore();
      }
      ctx.fillText(line, x, y);
    };
    let pos = 0;
    for (const char of value) {
      range.setStart(node, pos); pos += char.length; range.setEnd(node, pos);
      const rect = range.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      if (line && Math.abs(rect.top - top) > 1) { flush(); line = ""; }
      if (!line) { left = rect.left; top = rect.top; height = rect.height; }
      line += char;
    }
    flush();
  }
}
function background(ctx: CanvasRenderingContext2D, el: HTMLElement, base: DOMRect) {
  const r = el.getBoundingClientRect(), style = getComputedStyle(el);
  if (!r.width || !r.height) return;
  ctx.fillStyle = style.backgroundColor;
  const radius = Math.min(parseFloat(style.borderRadius) || 0, r.width / 2, r.height / 2);
  rounded(ctx, r.left - base.left, r.top - base.top, r.width, r.height, radius);
  ctx.fill();
}
export async function exportSharePng(data: ShareImage) {
  const { clocks, instant, duration, dst, chinese } = data;
  const t = (en: string, zh: string) => chinese ? zh : en;
  if (!clocks.length) throw Error("No clocks");
  const qr = data.qr, module = Math.max(1, Math.floor(124 / (qr.size + 8)));
  const qrSize = (qr.size + 8) * module;
  const time = (p: Wall) => pad(data.format === 12 ? p.hour % 12 || 12 : p.hour) + ":" + pad(p.minute);
  const ampm = (p: Wall) => data.format === 12 ? (p.hour < 12 ? t("AM", "上午") : t("PM", "下午")) : "";
  const label = (p: Wall) => P.clockLabel(time(p), ampm(p), chinese);
  const date = (p: Wall) => P.dateText(p, chinese, false);
  await data.prepareAstronomy();
  await document.fonts.ready;
  const stage = document.createElement("div");
  stage.className = "atlas-cards atlas-show-solar atlas-png-stage";
  stage.classList.toggle("atlas-show-phase", data.showPhase);
  stage.classList.toggle("atlas-compact", data.compact);
  stage.setAttribute("aria-hidden", "true");
  const grid = document.getElementById("cards")!;
  const gridWidth = Math.max(300, Math.round(grid.getBoundingClientRect().width));
  const columns = getComputedStyle(grid).gridTemplateColumns;
  Object.assign(stage.style, { position: "fixed", top: "0", left: "-100000px", width: gridWidth + "px", gridTemplateColumns: columns, pointerEvents: "none" });
  document.body.append(stage);
  try {
    const phaseId = clocks.some(c => c.id === data.home) ? data.home : clocks[0]!.id;
    for (const c of clocks) {
      const p = E.local(instant, c, dst), a = document.createElement("article");
      a.className = "atlas-card";
      a.dataset.period = period(p); a.dataset.clockType = c.type || "city";
      a.innerHTML = CARD_MARKUP;
      const q = (selector: string) => a.querySelector<HTMLElement>(selector)!;
      const tm = q(".atlas-time span"), ap = q(".atlas-time small");
      tm.textContent = time(p); ap.textContent = ampm(p);
      if (chinese && data.format === 12) tm.before(ap);
      q("h2").textContent = chinese ? c.zh : c.en;
      q(".atlas-date-text").textContent = date(p);
      const abbr = Z.abbreviation(c, instant, dst);
      q(".atlas-offset").textContent = (abbr ? abbr + " · " : "") + "UTC" + E.offsetLabel(E.effective(instant, c, dst));
      renderLandmark(q(".atlas-landmark"), chinese ? c.landmarkZh || "当地城市景观" : c.landmark);
      q(".atlas-action-group").remove();
      q(".atlas-home").remove(); // No relative-to-home or relative-to-now offset.
      if (duration !== null) {
        const end = E.local(instant + duration * E.MIN, c, dst);
        const same = end.year === p.year && end.month === p.month && end.day === p.day;
        const meeting = q(".atlas-meeting-end");
        meeting.hidden = false;
        meeting.textContent = t("Ends ", "结束 ") + label(end) + (same ? "" : " · " + date(end));
      }
      const solar = document.createElement("div");
      solar.className = "atlas-solar";
      data.addSolarRows(solar, c);
      let phase: HTMLButtonElement | null = null;
      if (data.showPhase && c.id === phaseId) {
        solar.classList.add("atlas-solar-home");
        phase = document.createElement("button");
        phase.className = "atlas-phase-slot";
        phase.append(data.diskIcon(), document.createTextNode(""));
        solar.append(phase);
      }
      q(".atlas-card-actions").before(solar);
      a.append(await data.artwork(c));
      stage.append(a);
      data.prepareCard({ c, a, phase, solar, time: tm, ampm: ap, date: q(".atlas-date-text"),
        relation: q(".atlas-day-relation"), offset: q(".atlas-offset"), work: q(".atlas-work-status"),
        changeLabel: q(".atlas-clock-change"), meetingEnd: q(".atlas-meeting-end"), homeOffset: null }, instant);
    }
    const base = stage.getBoundingClientRect(), margin = 16, width = Math.ceil(base.width) + margin * 2;
    const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Canvas unavailable");
    const titleWidth = width - margin * 3 - qrSize;
    if (titleWidth < 90) throw new RangeError("QR code too wide");
    font(ctx, 18, 650);
    const title = wrap(ctx, data.metadata.title || (duration ? t("Meeting", "会议") : t("Shared time", "分享时间")), titleWidth);
    font(ctx, 12);
    const description = data.metadata.description ? wrap(ctx, data.metadata.description, titleWidth) : [];
    const header = Math.max(qrSize + margin * 2, 68 + title.length * 23 + description.length * 17);
    const height = Math.ceil(header + base.height + margin);
    const scale = Math.min(2, Math.floor(8192 / Math.max(width, height)), Math.floor(Math.sqrt(16000000 / (width * height))));
    if (scale < 1) throw new RangeError("Image too large");
    canvas.width = width * scale; canvas.height = height * scale;
    ctx.scale(scale, scale);
    const bodyStyle = getComputedStyle(document.body);
    ctx.fillStyle = bodyStyle.backgroundColor; ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = bodyStyle.color; ctx.textBaseline = "top";
    font(ctx, 19, 750); ctx.fillText("TimeAtlas", margin, 14);
    let y = 42;
    font(ctx, 18, 650); for (const line of title) { ctx.fillText(line, margin, y); y += 23; }
    font(ctx, 12); for (const line of description) { ctx.fillText(line, margin, y); y += 17; }
    ctx.fillText(new Date(instant).toISOString().slice(0,16).replace("T"," ") + " UTC" + (duration ? " · " + duration + t(" min", " 分钟") : ""), margin, y + 4, titleWidth);
    const qrX = width - margin - qrSize, qrY = margin;
    ctx.fillStyle = "#e4f0ff"; ctx.fillRect(qrX, qrY, qrSize, qrSize);
    ctx.fillStyle = "#163c60";
    for (let y = 0; y < qr.size; y++) for (let x = 0; x < qr.size; x++) {
      if (qr.getModule(x,y)) ctx.fillRect(qrX + (x+4)*module, qrY + (y+4)*module, module, module);
    }
    for (const card of stage.querySelectorAll<HTMLElement>(".atlas-card")) {
      const r = card.getBoundingClientRect(), style = getComputedStyle(card);
      ctx.save();
      ctx.translate(margin + r.left - base.left, header + r.top - base.top);
      background(ctx, card, r); ctx.clip();
      const skyline = card.querySelector<SVGSVGElement>(".atlas-sky");
      if (skyline) await drawSvg(ctx, skyline, r);
      for (const row of card.querySelectorAll<HTMLElement>(".atlas-solar button")) background(ctx, row, r);
      for (const icon of card.querySelectorAll<SVGSVGElement>(".atlas-solar svg")) await drawSvg(ctx, icon, r);
      drawText(ctx, card, r);
      ctx.strokeStyle = style.borderColor; ctx.lineWidth = 1;
      rounded(ctx, .5, .5, r.width-1, r.height-1, parseFloat(style.borderRadius)); ctx.stroke();
      ctx.restore();
    }
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(Error("PNG encoding failed")), "image/png"));
    const url = URL.createObjectURL(blob), link = document.createElement("a");
    link.href = url; link.download = duration ? "TimeAtlas-meeting.png" : "TimeAtlas-share.png";
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } finally { stage.remove(); }
}
