import type { qrcodegen } from "../vendor/qrcodegen";

type Code = ReturnType<typeof qrcodegen.QrCode.encodeText>;
const LIGHT = "#e4f0ff", DARK = "#163c60";
const QUIET = 4;

// Use identical module colors and four-module quiet zone for both exports.
export function drawShareQr(ctx: CanvasRenderingContext2D, qr: Code, x: number, y: number, module: number) {
  const size = (qr.size + QUIET * 2) * module;
  ctx.fillStyle = LIGHT;
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = DARK;
  for (let row = 0; row < qr.size; row++)
    for (let col = 0; col < qr.size; col++)
      if (qr.getModule(col, row))
        ctx.fillRect(x + (col + QUIET) * module, y + (row + QUIET) * module, module, module);
}

export async function downloadPng(canvas: HTMLCanvasElement, name: string) {
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(b => b ? resolve(b) : reject(Error("PNG encoding failed")), "image/png"));
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url; link.download = name;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export async function exportQrPng(qr: Code) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Canvas unavailable");
  ctx.fillStyle = LIGHT;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const modules = qr.size + QUIET * 2;
  const module = Math.floor(canvas.width / modules);
  if (module < 1) throw new RangeError("QR code too large");
  const inset = Math.floor((canvas.width - modules * module) / 2);
  drawShareQr(ctx, qr, inset, inset, module);
  await downloadPng(canvas, "TimeAtlas-qr.png");
}
