import type { Site } from "../domain/types";
import coastline from "../data/coastline.txt?raw";
const radians = Math.PI / 180;
const rgb = (hex: string) =>
  [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
// Two color ramps indexed by the solar zenith cosine. The thin light line
// marks the geometric horizon. Sunset on the cards uses an apparent horizon.
function palette(land: boolean) {
  const stops: [number, string, string][] = [
    [-90, "09162e", "1b3960"],
    [-18, "142747", "30567a"],
    [-12, "324265", "596c91"],
    [-6, "785d79", "ab8091"],
    [-1, "d8916f", "fac396"],
    [0, "ffd9a1", "fff4ce"],
    [1, "e5b189", "ffdfab"],
    [9, "86b9d5", "dceddb"],
    [35, "6aaacf", "c3e3d4"],
    [90, "4896c0", "a8d6cd"],
  ];
  const colors = new Uint8ClampedArray(4097 * 4);
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1]!,
      b = stops[i]!;
    const start = Math.round(2048 * (1 + Math.sin(a[0] * radians))),
      end = Math.round(2048 * (1 + Math.sin(b[0] * radians)));
    const from = rgb(a[land ? 2 : 1]),
      to = rgb(b[land ? 2 : 1]);
    for (let j = start; j <= end; j++) {
      for (let k = 0; k < 3; k++)
        colors[j * 4 + k] =
          from[k]! + ((to[k]! - from[k]!) * (j - start)) / (end - start);
      colors[j * 4 + 3] = 255;
    }
  }
  return new Uint32Array(colors.buffer);
}
const sea = palette(false),
  land = palette(true);

export function terrain(canvas: HTMLCanvasElement, width: number) {
  const height = width / 2;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false })!;
  ctx.save();
  ctx.scale(width / 3600, height / 1800);
  ctx.fillStyle = "white";
  ctx.fill(new Path2D(coastline), "evenodd");
  ctx.restore();
  const image = ctx.getImageData(0, 0, width, height);
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i++)
    mask[i] = image.data[i * 4]! > 127 ? 1 : 0;
  const pixels = new Uint32Array(image.data.buffer),
    hour = new Float64Array(width);
  return (sun: Site) => {
    const dec = sun.lat * radians,
      cos = Math.cos(dec),
      sin = Math.sin(dec);
    for (let col = 0; col < width; col++)
      hour[col] =
        cos * Math.cos((((col + 0.5) * 360) / width - 180 - sun.lon) * radians);
    let i = 0;
    for (let row = 0; row < height; row++) {
      const lat = (90 - ((row + 0.5) * 180) / height) * radians;
      const base = 2048 * (1 + Math.sin(lat) * sin),
        scale = 2048 * Math.cos(lat);
      for (let col = 0; col < width; col++, i++) {
        const index = (base + hour[col]! * scale + 0.5) | 0;
        pixels[i] = (mask[i] ? land : sea)[index]!;
      }
    }
    ctx.putImageData(image, 0, 0);
    ctx.strokeStyle = "rgba(255,255,255,.17)";
    ctx.lineWidth = width / 1300;
    ctx.beginPath();
    for (let n = 1; n < 12; n++) {
      const col = (n * width) / 12;
      ctx.moveTo(col, 0);
      ctx.lineTo(col, height);
    }
    for (let n = 1; n < 6; n++) {
      const row = (n * height) / 6;
      ctx.moveTo(0, row);
      ctx.lineTo(width, row);
    }
    ctx.stroke();
  };
}
