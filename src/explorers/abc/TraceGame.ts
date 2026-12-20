/**
 * Letter Tracing: a full-screen canvas over ABC Adventure. The child follows a
 * pulsing green dot along each stroke of a big letter (capital, then small).
 * Tracing is forgiving: the finger only has to stay near the path, and a star
 * demonstrates the stroke when the child pauses. Nothing is ever marked wrong.
 */
import type { Sfx } from '../../audio/AudioManager';
import { letterInfo, voiceKeys } from './letters';
import { advance, pickTraceLetters, resample, strokeDone, strokesFor, type Pt } from './strokes';

export interface TraceHost {
  say(keys: string | string[], gap?: number): Promise<void>;
  sfx(s: Sfx): void;
  traced(): string[];
  /** A letter's capital and small forms are both traced. */
  letterTraced(letter: string): void;
  /** The round of three letters is complete. */
  finish(stars: number): void;
}

const W = 100;
const H = 125;
const PEN = 15; // stroke width in glyph units
const TOL = 17; // how far the finger may wander from the path
const DEMO_AFTER = 2600;
const HELP_AFTER = 7000;

interface Spark { x: number; y: number; vx: number; vy: number; life: number; c: string }

export class TraceGame {
  readonly el: HTMLElement;
  private readonly cv: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly letters: string[];
  private li = 0; // letter index
  private small = false; // tracing the lower case form
  private strokes: Pt[][] = [];
  private si = 0; // stroke index
  private pi = 0; // point index along the stroke
  private tracing = false;
  private finger: Pt | null = null;
  private lastMove = performance.now();
  private helped = false;
  private sparks: Spark[] = [];
  private raf = 0;
  private closed = false;
  private pausedUntil = 0;
  private scale = 1;
  private ox = 0;
  private oy = 0;
  private colour = '#FF5D73';

  constructor(private readonly host: TraceHost, letters?: string[]) {
    this.letters = letters ?? pickTraceLetters(host.traced(), 3);
    this.cv = document.createElement('canvas');
    this.cv.className = 'trace-canvas';
    this.cv.setAttribute('data-testid', 'trace-canvas');
    this.ctx = this.cv.getContext('2d');
    this.el = document.createElement('div');
    this.el.className = 'trace-game';
    this.el.setAttribute('data-testid', 'trace-game');
    const dots = document.createElement('div');
    dots.className = 'trace-dots';
    dots.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < this.letters.length; i++) dots.append(document.createElement('i'));
    this.el.append(this.cv, dots);
    this.cv.addEventListener('pointerdown', this.onDown);
    this.cv.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onUp);
    window.addEventListener('resize', this.layout);
  }

  start(): void {
    this.layout();
    this.load();
    void this.host.say(['trace_intro', 'trace_big', voiceKeys.name(this.letters[0])]);
    const loop = (): void => {
      if (this.closed) return;
      this.tick();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  close(): void {
    this.closed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onUp);
    window.removeEventListener('resize', this.layout);
    this.el.remove();
  }

  repeatPrompt(): void {
    const l = this.letters[this.li];
    if (!l) return;
    void this.host.say([this.small ? 'trace_small' : 'trace_big', voiceKeys.name(l)]);
  }

  /** Test hook: current letter, progress and where the next points are on screen. */
  debug(): unknown {
    const pts = this.strokes[this.si] ?? [];
    const ahead = pts.slice(this.pi, this.pi + 400).map((p) => this.toScreen(p));
    return {
      letters: this.letters,
      char: this.char,
      stroke: this.si,
      strokes: this.strokes.length,
      index: this.pi,
      length: pts.length,
      paused: performance.now() < this.pausedUntil,
      done: this.li >= this.letters.length,
      path: ahead,
    };
  }

  // ------------------------------------------------------------------ state

  private get char(): string {
    const l = this.letters[this.li] ?? '';
    return this.small ? l.toLowerCase() : l;
  }

  private load(): void {
    const l = this.letters[this.li];
    if (!l) return;
    this.colour = letterInfo(l).colour;
    this.strokes = strokesFor(this.char).map((s) => resample(s, 2.5));
    this.si = 0;
    this.pi = 0;
    this.helped = false;
    this.lastMove = performance.now();
    const dots = this.el.querySelectorAll('.trace-dots i');
    dots.forEach((d, i) => d.classList.toggle('on', i < this.li));
    dots.forEach((d, i) => d.classList.toggle('now', i === this.li));
  }

  private strokeFinished(): void {
    this.host.sfx('chime');
    this.burst(this.strokes[this.si][this.strokes[this.si].length - 1], 10);
    this.tracing = false;
    this.si++;
    this.pi = 0;
    if (this.si < this.strokes.length) return;
    // Whole glyph done.
    const l = this.letters[this.li];
    this.pausedUntil = performance.now() + 1900;
    this.celebrate();
    if (!this.small) {
      void this.host.say([voiceKeys.name(l), 'trace_small']);
      window.setTimeout(() => {
        if (this.closed) return;
        this.small = true;
        this.load();
      }, 1700);
      return;
    }
    this.host.letterTraced(l);
    const last = this.li === this.letters.length - 1;
    void this.host.say([voiceKeys.phonic(l), voiceKeys.word(l), last ? 'trace_done' : 'trace_big'].concat(last ? [] : [voiceKeys.name(this.letters[this.li + 1])]));
    window.setTimeout(() => {
      if (this.closed) return;
      this.li++;
      this.small = false;
      if (this.li >= this.letters.length) {
        this.host.finish(3);
        return;
      }
      this.load();
    }, 2200);
  }

  // ------------------------------------------------------------------ input

  private readonly onDown = (e: PointerEvent): void => {
    if (performance.now() < this.pausedUntil || this.li >= this.letters.length) return;
    const p = this.toGlyph(e.clientX, e.clientY);
    const pts = this.strokes[this.si];
    if (!pts) return;
    const head = pts[this.pi];
    this.finger = p;
    this.lastMove = performance.now();
    if (Math.hypot(head[0] - p[0], head[1] - p[1]) <= TOL * 1.5) {
      this.tracing = true;
      this.cv.setPointerCapture?.(e.pointerId);
      this.follow(p);
    } else {
      this.host.sfx('soft');
    }
  };

  private readonly onMove = (e: PointerEvent): void => {
    const p = this.toGlyph(e.clientX, e.clientY);
    this.finger = p;
    if (!this.tracing) return;
    this.lastMove = performance.now();
    this.follow(p);
  };

  private readonly onUp = (): void => {
    this.tracing = false;
    this.finger = null;
  };

  private follow(p: Pt): void {
    const pts = this.strokes[this.si];
    if (!pts) return;
    const next = advance(pts, this.pi, p[0], p[1], TOL, 7);
    if (next > this.pi) {
      this.pi = next;
      if (Math.random() < 0.5) this.spark(pts[next], 1);
    }
    if (strokeDone(pts, this.pi)) this.strokeFinished();
  }

  // ------------------------------------------------------------------ drawing

  private readonly layout = (): void => {
    const r = this.el.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, r.width);
    const h = Math.max(1, r.height);
    this.cv.width = Math.round(w * dpr);
    this.cv.height = Math.round(h * dpr);
    this.cv.style.width = `${w}px`;
    this.cv.style.height = `${h}px`;
    this.scale = Math.min((w * 0.8) / W, (h * 0.8) / H);
    this.ox = (w - W * this.scale) / 2;
    this.oy = (h - H * this.scale) / 2 + h * 0.03;
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  private toGlyph(cx: number, cy: number): Pt {
    const r = this.cv.getBoundingClientRect();
    return [(cx - r.left - this.ox) / this.scale, (cy - r.top - this.oy) / this.scale];
  }

  private toScreen(p: Pt): [number, number] {
    const r = this.cv.getBoundingClientRect();
    return [Math.round(r.left + this.ox + p[0] * this.scale), Math.round(r.top + this.oy + p[1] * this.scale)];
  }

  private path(c: CanvasRenderingContext2D, pts: Pt[], from = 0, to = pts.length - 1): void {
    c.beginPath();
    c.moveTo(pts[from][0], pts[from][1]);
    for (let i = from + 1; i <= to; i++) c.lineTo(pts[i][0], pts[i][1]);
    if (from === to) c.lineTo(pts[from][0] + 0.01, pts[from][1]);
  }

  private tick(): void {
    const c = this.ctx;
    if (!c) return;
    const now = performance.now();
    const r = this.cv.getBoundingClientRect();
    c.clearRect(0, 0, r.width, r.height);
    if (this.li >= this.letters.length) return this.drawSparks(c);
    c.save();
    c.translate(this.ox, this.oy);
    c.scale(this.scale, this.scale);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    // Ghost letter with a soft outline.
    for (const s of this.strokes) {
      this.path(c, s);
      c.strokeStyle = '#D9CDEB';
      c.lineWidth = PEN + 3;
      c.stroke();
      c.strokeStyle = '#FFFFFF';
      c.lineWidth = PEN;
      c.stroke();
    }
    // Finished strokes and the traced part of the current one.
    this.strokes.forEach((s, i) => {
      if (i > this.si) return;
      const end = i < this.si ? s.length - 1 : this.pi;
      if (i === this.si && this.pi === 0) return;
      this.path(c, s, 0, end);
      c.strokeStyle = this.colour;
      c.lineWidth = PEN - 2;
      c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.45)';
      c.lineWidth = PEN * 0.28;
      c.stroke();
    });
    // Dashed guide for what is left.
    c.setLineDash([2.2, 3.6]);
    c.strokeStyle = '#B9A8D6';
    c.lineWidth = 1.6;
    for (let i = this.si; i < this.strokes.length; i++) {
      const s = this.strokes[i];
      const from = i === this.si ? this.pi : 0;
      if (from < s.length - 1) {
        this.path(c, s, from);
        c.stroke();
      }
    }
    c.setLineDash([]);
    const pts = this.strokes[this.si];
    const paused = now < this.pausedUntil;
    if (pts && !paused) {
      // Arrow pointing the way, then the pulsing start dot.
      const head = pts[this.pi];
      const ahead = pts[Math.min(pts.length - 1, this.pi + 5)];
      const ang = Math.atan2(ahead[1] - head[1], ahead[0] - head[0]);
      if (pts.length > 4) {
        c.save();
        c.translate(head[0] + Math.cos(ang) * 11, head[1] + Math.sin(ang) * 11);
        c.rotate(ang);
        c.fillStyle = '#2A1E3B';
        c.beginPath();
        c.moveTo(4.5, 0);
        c.lineTo(-2.5, -4);
        c.lineTo(-2.5, 4);
        c.closePath();
        c.fill();
        c.restore();
      }
      const pulse = 1 + Math.sin(now / 180) * 0.15;
      c.beginPath();
      c.arc(head[0], head[1], 6.5 * pulse, 0, Math.PI * 2);
      c.fillStyle = '#2EC27E';
      c.fill();
      c.lineWidth = 1.6;
      c.strokeStyle = '#FFFFFF';
      c.stroke();
      // Demo star after a pause.
      const idle = now - this.lastMove;
      if (!this.tracing && idle > DEMO_AFTER) {
        const span = pts.length - 1 - this.pi;
        const t = ((idle - DEMO_AFTER) % 1800) / 1800;
        const p = pts[this.pi + Math.round(span * t)];
        this.star(c, p[0], p[1], 6, now);
        if (!this.helped && idle > HELP_AFTER) {
          this.helped = true;
          void this.host.say('trace_help');
        }
      }
    }
    c.restore();
    // Finger glow.
    if (this.finger && this.tracing) {
      const [fx, fy] = [this.ox + this.finger[0] * this.scale, this.oy + this.finger[1] * this.scale];
      c.beginPath();
      c.arc(fx, fy, 16, 0, Math.PI * 2);
      c.fillStyle = 'rgba(255,224,102,0.45)';
      c.fill();
    }
    this.drawSparks(c);
  }

  private star(c: CanvasRenderingContext2D, x: number, y: number, r: number, now: number): void {
    c.save();
    c.translate(x, y);
    c.rotate(now / 400);
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? r * 0.45 : r;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    c.closePath();
    c.fillStyle = '#FFD23F';
    c.fill();
    c.lineWidth = 1;
    c.strokeStyle = '#E08A00';
    c.stroke();
    c.restore();
  }

  private spark(p: Pt, n: number): void {
    const cols = ['#FFD23F', '#FF7EB6', '#7BDFF2', '#FFFFFF', this.colour];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 0.6 + Math.random() * 1.8;
      this.sparks.push({ x: this.ox + p[0] * this.scale, y: this.oy + p[1] * this.scale, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.8, life: 1, c: cols[(Math.random() * cols.length) | 0] });
    }
    if (this.sparks.length > 220) this.sparks.splice(0, this.sparks.length - 220);
  }

  private burst(p: Pt, n: number): void {
    this.spark(p, n);
  }

  private celebrate(): void {
    this.host.sfx('star');
    for (const s of this.strokes) for (let i = 0; i < s.length; i += 6) this.spark(s[i], 1);
    this.el.classList.remove('yay');
    void this.el.offsetWidth;
    this.el.classList.add('yay');
  }

  private drawSparks(c: CanvasRenderingContext2D): void {
    for (const s of this.sparks) {
      s.x += s.vx * 2;
      s.y += s.vy * 2;
      s.vy += 0.06;
      s.life -= 0.022;
      if (s.life <= 0) continue;
      c.globalAlpha = s.life;
      c.fillStyle = s.c;
      c.beginPath();
      c.arc(s.x, s.y, 3 + s.life * 3, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    this.sparks = this.sparks.filter((s) => s.life > 0);
  }
}
