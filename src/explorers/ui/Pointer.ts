/**
 * Touch-first pointer handling on the 3D canvas: tells taps from drags with
 * a generous slop so wobbly little fingers still register as taps.
 */
export interface PointerHandlers {
  down?: (x: number, y: number) => boolean | void;
  move?: (x: number, y: number, dx: number, dy: number) => void;
  up?: (x: number, y: number, wasDrag: boolean) => void;
  tap?: (x: number, y: number) => void;
}

export class CanvasPointer {
  private active: number | null = null;
  private startX = 0;
  private startY = 0;
  private lastX = 0;
  private lastY = 0;
  private dragging = false;
  handlers: PointerHandlers = {};
  private readonly slop = 14;

  constructor(private canvas: HTMLCanvasElement) {
    canvas.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
  }

  private pos(e: PointerEvent): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  private onDown = (e: PointerEvent): void => {
    if (this.active !== null) return;
    this.active = e.pointerId;
    const [x, y] = this.pos(e);
    this.startX = this.lastX = x;
    this.startY = this.lastY = y;
    this.dragging = false;
    this.handlers.down?.(x, y);
  };

  private onMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.active) return;
    const [x, y] = this.pos(e);
    if (!this.dragging && Math.hypot(x - this.startX, y - this.startY) > this.slop) this.dragging = true;
    if (this.dragging) this.handlers.move?.(x, y, x - this.lastX, y - this.lastY);
    this.lastX = x;
    this.lastY = y;
  };

  private onUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.active) return;
    this.active = null;
    const [x, y] = this.pos(e);
    this.handlers.up?.(x, y, this.dragging);
    if (!this.dragging) this.handlers.tap?.(x, y);
    this.dragging = false;
  };

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
  }
}
