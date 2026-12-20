/**
 * Letter tracing paths for every upper and lower case letter, in the order and
 * direction children are taught to write them. Coordinates sit in a 100 x 125
 * box (y down): capitals from y=15 to the baseline at y=95; lower case x-height
 * from y=50, ascenders from y=15, descenders to y=118.
 */
export type Pt = [number, number];
export type Stroke = Pt[];

/** Straight segment. */
const L = (x1: number, y1: number, x2: number, y2: number): Pt[] => [[x1, y1], [x2, y2]];

/** Elliptical arc from angle a0 to a1 in degrees (0 = right, 90 = down). */
function A(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number): Pt[] {
  const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / 12));
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return out;
}

/** One continuous stroke made of segments (duplicate joints removed). */
function S(...parts: Pt[][]): Stroke {
  const out: Pt[] = [];
  for (const p of parts) {
    for (const q of p) {
      const last = out[out.length - 1];
      if (!last || Math.hypot(last[0] - q[0], last[1] - q[1]) > 0.01) out.push(q);
    }
  }
  return out;
}

/** A dot (i, j): a tiny stroke that a single touch completes. */
const DOT = (x: number, y: number): Stroke => [[x, y - 1], [x, y + 1]];

export const UPPER: Record<string, Stroke[]> = {
  A: [S(L(50, 15, 18, 95)), S(L(50, 15, 82, 95)), S(L(31, 65, 69, 65))],
  B: [S(L(25, 15, 25, 95)), S(L(25, 15, 55, 15), A(55, 34, 20, 19, -90, 90), L(55, 53, 25, 53)), S(L(25, 53, 58, 53), A(58, 74, 22, 21, -90, 90), L(58, 95, 25, 95))],
  C: [S(A(55, 55, 32, 40, -40, -320))],
  D: [S(L(25, 15, 25, 95)), S(L(25, 15, 45, 15), A(45, 55, 33, 40, -90, 90), L(45, 95, 25, 95))],
  E: [S(L(25, 15, 25, 95)), S(L(25, 15, 75, 15)), S(L(25, 55, 65, 55)), S(L(25, 95, 75, 95))],
  F: [S(L(25, 15, 25, 95)), S(L(25, 15, 75, 15)), S(L(25, 55, 65, 55))],
  G: [S(A(55, 55, 32, 40, -40, -320), L(79.5, 80.7, 79, 58), L(79, 58, 58, 58))],
  H: [S(L(22, 15, 22, 95)), S(L(78, 15, 78, 95)), S(L(22, 55, 78, 55))],
  I: [S(L(50, 15, 50, 95)), S(L(32, 15, 68, 15)), S(L(32, 95, 68, 95))],
  J: [S(L(65, 15, 65, 72), A(45, 72, 20, 23, 0, 180))],
  K: [S(L(25, 15, 25, 95)), S(L(75, 15, 25, 60)), S(L(41, 46, 77, 95))],
  L: [S(L(25, 15, 25, 95), L(25, 95, 75, 95))],
  M: [S(L(18, 95, 18, 15)), S(L(18, 15, 50, 65), L(50, 65, 82, 15)), S(L(82, 15, 82, 95))],
  N: [S(L(22, 95, 22, 15)), S(L(22, 15, 78, 95)), S(L(78, 95, 78, 15))],
  O: [S(A(50, 55, 32, 40, -90, -450))],
  P: [S(L(25, 15, 25, 95)), S(L(25, 15, 52, 15), A(52, 35, 22, 20, -90, 90), L(52, 55, 25, 55))],
  Q: [S(A(50, 55, 32, 40, -90, -450)), S(L(56, 72, 84, 100))],
  R: [S(L(25, 15, 25, 95)), S(L(25, 15, 52, 15), A(52, 35, 22, 20, -90, 90), L(52, 55, 25, 55)), S(L(45, 55, 78, 95))],
  S: [S(A(50, 35, 24, 20, -20, -270), A(50, 75, 26, 20, -90, 140))],
  T: [S(L(20, 15, 80, 15)), S(L(50, 15, 50, 95))],
  U: [S(L(22, 15, 22, 65), A(50, 65, 28, 30, 180, 0), L(78, 65, 78, 15))],
  V: [S(L(18, 15, 50, 95), L(50, 95, 82, 15))],
  W: [S(L(12, 15, 30, 95), L(30, 95, 50, 40), L(50, 40, 70, 95), L(70, 95, 88, 15))],
  X: [S(L(22, 15, 78, 95)), S(L(78, 15, 22, 95))],
  Y: [S(L(20, 15, 50, 55)), S(L(80, 15, 50, 55), L(50, 55, 50, 95))],
  Z: [S(L(22, 15, 78, 15), L(78, 15, 22, 95), L(22, 95, 78, 95))],
};

export const LOWER: Record<string, Stroke[]> = {
  a: [S(A(47, 72, 22, 23, -20, -380)), S(L(70, 50, 70, 95))],
  b: [S(L(28, 15, 28, 95)), S(A(50, 72, 22, 23, 180, 540))],
  c: [S(A(52, 72, 24, 23, -35, -325))],
  d: [S(A(50, 72, 22, 23, -20, -380)), S(L(72, 15, 72, 95))],
  e: [S(L(28, 72, 74, 72), A(51, 72, 23, 23, 0, -320))],
  f: [S(A(62, 30, 14, 15, -30, -180), L(48, 30, 48, 95)), S(L(32, 52, 66, 52))],
  g: [S(A(47, 70, 21, 20, -20, -380)), S(L(68, 50, 68, 100), A(48, 100, 20, 16, 0, 160))],
  h: [S(L(28, 15, 28, 95)), S(A(49, 70, 21, 20, 180, 360), L(70, 70, 70, 95))],
  i: [S(L(50, 52, 50, 95)), DOT(50, 35)],
  j: [S(L(56, 52, 56, 104), A(41, 104, 15, 13, 0, 160)), DOT(56, 35)],
  k: [S(L(28, 15, 28, 95)), S(L(68, 50, 28, 78)), S(L(42, 68, 70, 95))],
  l: [S(L(50, 15, 50, 95))],
  m: [S(L(18, 52, 18, 95)), S(A(32, 66, 14, 15, 180, 360), L(46, 66, 46, 95)), S(A(60, 66, 14, 15, 180, 360), L(74, 66, 74, 95))],
  n: [S(L(28, 52, 28, 95)), S(A(49, 70, 21, 20, 180, 360), L(70, 70, 70, 95))],
  o: [S(A(50, 72, 23, 23, -90, -450))],
  p: [S(L(28, 52, 28, 118)), S(A(50, 72, 22, 23, 180, 540))],
  q: [S(A(48, 72, 22, 23, -20, -380)), S(L(70, 52, 70, 118))],
  r: [S(L(30, 52, 30, 95)), S(A(50, 68, 20, 16, 180, 315))],
  s: [S(A(50, 61, 17, 11, -20, -270), A(50, 83, 19, 12, -90, 140))],
  t: [S(L(48, 25, 48, 95)), S(L(32, 52, 66, 52))],
  u: [S(L(28, 52, 28, 73), A(49, 73, 21, 22, 180, 0), L(70, 73, 70, 52)), S(L(70, 52, 70, 95))],
  v: [S(L(25, 52, 50, 95), L(50, 95, 75, 52))],
  w: [S(L(15, 52, 30, 95), L(30, 95, 50, 62), L(50, 62, 70, 95), L(70, 95, 85, 52))],
  x: [S(L(28, 52, 72, 95)), S(L(72, 52, 28, 95))],
  y: [S(L(25, 52, 50, 95)), S(L(75, 52, 38, 118))],
  z: [S(L(28, 52, 72, 52), L(72, 52, 28, 95), L(28, 95, 72, 95))],
};

/** Evenly spaced points along a stroke, `step` units apart (for progress tracking). */
export function resample(stroke: Stroke, step = 2.5): Pt[] {
  if (stroke.length < 2) return stroke.slice();
  const out: Pt[] = [stroke[0]];
  let carry = 0;
  for (let i = 1; i < stroke.length; i++) {
    const [x0, y0] = stroke[i - 1];
    const [x1, y1] = stroke[i];
    const len = Math.hypot(x1 - x0, y1 - y0);
    let d = step - carry;
    while (d <= len) {
      const t = d / len;
      out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
      d += step;
    }
    carry = len - (d - step);
  }
  const last = stroke[stroke.length - 1];
  const tail = out[out.length - 1];
  if (Math.hypot(tail[0] - last[0], tail[1] - last[1]) > 0.5) out.push(last);
  return out;
}

export const strokesFor = (ch: string): Stroke[] => (ch === ch.toUpperCase() ? UPPER[ch] : LOWER[ch]) ?? [];

/**
 * Forgiving tracing progress: the finger pulls the trace along while it stays
 * within `tol` of the next points. It can skip a few points (shaky hands) but
 * never jump across the letter.
 */
export function advance(points: Pt[], index: number, x: number, y: number, tol = 16, look = 6): number {
  let best = index;
  for (let i = index + 1; i < Math.min(points.length, index + 1 + look); i++) {
    if (Math.hypot(points[i][0] - x, points[i][1] - y) <= tol) best = i;
  }
  return best;
}

/** Letters for one tracing round: untraced first, in alphabet order, then repeats. */
export function pickTraceLetters(traced: readonly string[], n = 3): string[] {
  const all = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const fresh = all.filter((l) => !traced.includes(l));
  const old = all.filter((l) => traced.includes(l));
  const start = traced.length % Math.max(1, old.length);
  return [...fresh, ...old.slice(start), ...old.slice(0, start)].slice(0, n);
}

/** True once the trace has reached the end of a stroke (a dot needs one touch). */
export const strokeDone = (points: readonly Pt[], index: number): boolean => index >= points.length - 2;
