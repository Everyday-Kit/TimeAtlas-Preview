import type { Site } from "./types";
const x = (lon: number) => (180 + lon) / 360;
const y = (lat: number) => (90 - lat) / 180;
export function project(p: Site) {
  return { x: x(p.lon), y: y(p.lat) };
}
export function unproject(x: number, y: number): Site {
  return { lon: x * 360 - 180, lat: 90 - y * 180 };
}

export class Viewport {
  zoom = 1;
  cx = 0.5;
  cy = 0.5;
  revision = 0;
  move(dx: number, dy: number, zoom = this.zoom) {
    this.zoom = Math.max(1, Math.min(8, zoom));
    this.cx = (((this.cx + dx) % 1) + 1) % 1;
    const half = 0.5 / this.zoom;
    this.cy = Math.max(half, Math.min(1 - half, this.cy + dy));
    this.revision++;
  }
  reset() {
    this.cx = this.cy = 0.5;
    this.move(0, 0, 1);
  }
  locate(p: Site) {
    const v = project(p);
    const dx = v.x - this.cx;
    return {
      x: 0.5 + (dx - Math.round(dx)) * this.zoom,
      y: 0.5 + (v.y - this.cy) * this.zoom,
    };
  }
  at(x: number, y: number) {
    return unproject(
      (((this.cx + (x - 0.5) / this.zoom) % 1) + 1) % 1,
      this.cy + (y - 0.5) / this.zoom,
    );
  }
  // One transform for both raster and vector layers. Repeat only at the seam.
  paint(ctx: CanvasRenderingContext2D, draw: () => void) {
    const { width, height } = ctx.canvas;
    ctx.clearRect(0, 0, width, height);
    const z = this.zoom;
    for (let i = -1; i <= 1; i++) {
      const left = 0.5 + (i - this.cx) * z;
      if (left >= 1 || left + z <= 0) continue;
      ctx.save();
      ctx.setTransform(
        width * z,
        0,
        0,
        height * z,
        width * left,
        height * (0.5 - this.cy * z),
      );
      draw();
      ctx.restore();
    }
  }
}
