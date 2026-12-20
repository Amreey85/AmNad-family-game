/**
 * Colouring-book pictures and a forgiving flood fill for the Creative Art
 * Studio easel. Pictures are drawn as thick ink outlines on a square canvas;
 * the fill treats any opaque outline pixel as a wall.
 */

export interface Picture {
  name: string;
  /** Draw the outline at `size` × `size` pixels. */
  draw(ctx: CanvasRenderingContext2D, size: number): void;
  /** Points inside distinct parts of the picture, as [x, y] fractions (top-left origin). */
  probes: [number, number][];
}

export const INK = '#2A1E3B';
const p = (x: number, y: number): [number, number] => [x / 512, y / 512];

function pen(ctx: CanvasRenderingContext2D, size: number): number {
  const s = size / 512;
  ctx.save();
  ctx.scale(s, s);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 9;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  return s;
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.stroke();
}

function poly(ctx: CanvasRenderingContext2D, pts: number[]): void {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.stroke();
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

export const PICTURES: Picture[] = [
  {
    name: 'fish',
    draw(ctx, size) {
      pen(ctx, size);
      ellipse(ctx, 280, 256, 150, 95);
      // Stripes, clipped to the body.
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(280, 256, 150, 95, 0, 0, Math.PI * 2);
      ctx.clip();
      line(ctx, 230, 150, 230, 360);
      line(ctx, 320, 150, 320, 360);
      ctx.restore();
      poly(ctx, [130, 256, 50, 170, 50, 342]);
      poly(ctx, [250, 166, 300, 90, 330, 170]);
      circle(ctx, 372, 228, 22);
      circle(ctx, 440, 120, 18);
      circle(ctx, 470, 70, 12);
      ctx.restore();
    },
    probes: [p(180, 256), p(275, 300), p(390, 300), p(85, 256), p(293, 140), p(440, 120)],
  },
  {
    name: 'house',
    draw(ctx, size) {
      pen(ctx, size);
      poly(ctx, [140, 240, 372, 240, 372, 420, 140, 420]);
      poly(ctx, [110, 240, 256, 110, 402, 240]);
      poly(ctx, [220, 320, 292, 320, 292, 420, 220, 420]);
      poly(ctx, [162, 280, 212, 280, 212, 330, 162, 330]);
      poly(ctx, [300, 280, 350, 280, 350, 330, 300, 330]);
      circle(ctx, 432, 88, 40);
      line(ctx, 40, 440, 472, 440);
      ctx.restore();
    },
    probes: [p(256, 270), p(256, 190), p(256, 370), p(187, 305), p(325, 305), p(432, 88)],
  },
  {
    name: 'flower',
    draw(ctx, size) {
      pen(ctx, size);
      for (let k = 0; k < 5; k++) {
        const a = ((-90 + 72 * k) * Math.PI) / 180;
        circle(ctx, 256 + 80 * Math.cos(a), 200 + 80 * Math.sin(a), 45);
      }
      circle(ctx, 256, 200, 45);
      line(ctx, 256, 245, 256, 470);
      ellipse(ctx, 305, 400, 42, 18, -0.5);
      ctx.restore();
    },
    probes: (() => {
      const out: [number, number][] = [p(256, 200)];
      for (let k = 0; k < 4; k++) {
        const a = ((-90 + 72 * k) * Math.PI) / 180;
        out.push(p(256 + 100 * Math.cos(a), 200 + 100 * Math.sin(a)));
      }
      out.push(p(305, 400));
      return out;
    })(),
  },
  {
    name: 'butterfly',
    draw(ctx, size) {
      pen(ctx, size);
      ellipse(ctx, 170, 190, 85, 70);
      ellipse(ctx, 342, 190, 85, 70);
      ellipse(ctx, 185, 330, 60, 55);
      ellipse(ctx, 327, 330, 60, 55);
      ellipse(ctx, 256, 256, 18, 110);
      circle(ctx, 160, 180, 20);
      circle(ctx, 352, 180, 20);
      line(ctx, 248, 150, 215, 80);
      line(ctx, 264, 150, 297, 80);
      ctx.restore();
    },
    probes: [p(256, 256), p(120, 220), p(392, 220), p(170, 355), p(342, 355), p(160, 180)],
  },
];

/** 1 where the outline blocks a fill, 0 where paint can flow. */
export function outlineMask(data: Uint8ClampedArray | Uint8Array, w: number, h: number): Uint8Array {
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) mask[i] = data[i * 4 + 3] > 60 ? 1 : 0;
  return mask;
}

function hexRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.replace('#', ''), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** Nearest open pixel to (x, y) within a small radius, so taps on a line still count. */
function nearestOpen(mask: Uint8Array, w: number, h: number, x: number, y: number): number {
  for (let r = 0; r <= 16; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const px = x + dx;
        const py = y + dy;
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        if (!mask[py * w + px]) return py * w + px;
      }
    }
  }
  return -1;
}

/**
 * Fill the open region containing (x, y) with `hex`, writing RGBA into
 * `img`. Each region gets a stable id in `regionOf`; filling a region again
 * recolours it. Returns the region id, or -1 when nothing could be filled.
 */
export function floodFill(
  mask: Uint8Array,
  w: number,
  h: number,
  x: number,
  y: number,
  hex: string,
  img: Uint8ClampedArray | Uint8Array,
  regionOf: Int32Array,
): number {
  const xi = Math.max(0, Math.min(w - 1, Math.round(x)));
  const yi = Math.max(0, Math.min(h - 1, Math.round(y)));
  const start = nearestOpen(mask, w, h, xi, yi);
  if (start < 0) return -1;
  const [r, g, b] = hexRgb(hex);
  const paint = (i: number) => {
    img[i * 4] = r;
    img[i * 4 + 1] = g;
    img[i * 4 + 2] = b;
    img[i * 4 + 3] = 255;
  };
  const known = regionOf[start];
  if (known >= 0) {
    for (let i = 0; i < w * h; i++) if (regionOf[i] === known) paint(i);
    return known;
  }
  let id = 0;
  for (let i = 0; i < w * h; i++) if (regionOf[i] >= id) id = regionOf[i] + 1;
  const stack = new Int32Array(w * h);
  let top = 0;
  stack[top++] = start;
  regionOf[start] = id;
  while (top > 0) {
    const i = stack[--top];
    paint(i);
    const px = i % w;
    const py = (i - px) / w;
    if (px > 0) visit(i - 1);
    if (px < w - 1) visit(i + 1);
    if (py > 0) visit(i - w);
    if (py < h - 1) visit(i + w);
  }
  return id;

  function visit(n: number): void {
    if (mask[n] || regionOf[n] >= 0) return;
    regionOf[n] = id;
    stack[top++] = n;
  }
}
