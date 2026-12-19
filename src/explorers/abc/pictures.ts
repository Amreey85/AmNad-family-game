/**
 * Original hand-coded illustrations for the 26 picture words, drawn on a
 * canvas in one consistent sticker style (bold outline, soft highlight).
 * Used on 3D picture cards, balloons and the sticker book.
 */
type Ctx = CanvasRenderingContext2D;
const INK = '#2A1E3B';

function style(c: Ctx, s: number, fill: string): void {
  c.fillStyle = fill;
  c.strokeStyle = INK;
  c.lineWidth = s * 0.028;
  c.lineJoin = 'round';
  c.lineCap = 'round';
}
function ellipse(c: Ctx, s: number, x: number, y: number, rx: number, ry: number, fill: string, rot = 0): void {
  style(c, s, fill);
  c.beginPath();
  c.ellipse(x * s, y * s, rx * s, ry * s, rot, 0, Math.PI * 2);
  c.fill();
  c.stroke();
}
function poly(c: Ctx, s: number, pts: number[][], fill: string, close = true): void {
  style(c, s, fill);
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x * s, y * s) : c.moveTo(x * s, y * s)));
  if (close) c.closePath();
  if (fill !== 'none') c.fill();
  c.stroke();
}
function rrect(c: Ctx, s: number, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  style(c, s, fill);
  c.beginPath();
  c.roundRect(x * s, y * s, w * s, h * s, r * s);
  c.fill();
  c.stroke();
}
function shine(c: Ctx, s: number, x: number, y: number, r: number): void {
  c.fillStyle = 'rgba(255,255,255,0.7)';
  c.beginPath();
  c.ellipse(x * s, y * s, r * s, r * 0.6 * s, -0.6, 0, Math.PI * 2);
  c.fill();
}
function eyes(c: Ctx, s: number, x1: number, x2: number, y: number, r = 0.035): void {
  for (const x of [x1, x2]) {
    c.fillStyle = INK;
    c.beginPath();
    c.arc(x * s, y * s, r * s, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc((x - r * 0.35) * s, (y - r * 0.35) * s, r * 0.38 * s, 0, Math.PI * 2);
    c.fill();
  }
}
function smile(c: Ctx, s: number, x: number, y: number, w: number): void {
  c.strokeStyle = INK;
  c.lineWidth = s * 0.022;
  c.beginPath();
  c.arc(x * s, y * s, w * s, 0.15 * Math.PI, 0.85 * Math.PI);
  c.stroke();
}
function line(c: Ctx, s: number, pts: number[][], colour = INK, w = 0.028): void {
  c.strokeStyle = colour;
  c.lineWidth = w * s;
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x * s, y * s) : c.moveTo(x * s, y * s)));
  c.stroke();
}

const DRAW: Record<string, (c: Ctx, s: number) => void> = {
  apple: (c, s) => {
    ellipse(c, s, 0.5, 0.56, 0.3, 0.28, '#FF4D5E');
    line(c, s, [[0.5, 0.32], [0.53, 0.18]], '#7A4A2A', 0.04);
    ellipse(c, s, 0.62, 0.22, 0.09, 0.045, '#3CC46B', -0.5);
    shine(c, s, 0.38, 0.45, 0.06);
  },
  ball: (c, s) => {
    ellipse(c, s, 0.5, 0.52, 0.32, 0.32, '#3A86FF');
    c.save();
    c.beginPath();
    c.arc(0.5 * s, 0.52 * s, 0.32 * s, 0, Math.PI * 2);
    c.clip();
    c.fillStyle = '#FFD23F';
    c.fillRect(0.15 * s, 0.42 * s, 0.7 * s, 0.2 * s);
    c.restore();
    ellipse(c, s, 0.5, 0.52, 0.32, 0.32, 'rgba(0,0,0,0)');
    shine(c, s, 0.38, 0.36, 0.07);
  },
  cat: (c, s) => {
    poly(c, s, [[0.22, 0.42], [0.27, 0.14], [0.44, 0.3]], '#FFA94D');
    poly(c, s, [[0.78, 0.42], [0.73, 0.14], [0.56, 0.3]], '#FFA94D');
    ellipse(c, s, 0.5, 0.52, 0.32, 0.27, '#FFA94D');
    eyes(c, s, 0.39, 0.61, 0.48);
    ellipse(c, s, 0.5, 0.58, 0.04, 0.03, '#FF7A9C');
    smile(c, s, 0.5, 0.58, 0.07);
    for (const sd of [-1, 1]) line(c, s, [[0.5 + sd * 0.12, 0.6], [0.5 + sd * 0.3, 0.57]], INK, 0.012);
  },
  duck: (c, s) => {
    ellipse(c, s, 0.52, 0.64, 0.3, 0.2, '#FFE14D');
    ellipse(c, s, 0.4, 0.38, 0.17, 0.17, '#FFE14D');
    poly(c, s, [[0.22, 0.4], [0.08, 0.44], [0.22, 0.48]], '#FF9F1C');
    eyes(c, s, 0.36, 0.36, 0.34, 0.03);
    ellipse(c, s, 0.6, 0.62, 0.12, 0.07, '#F5C518', 0.3);
  },
  egg: (c, s) => {
    ellipse(c, s, 0.5, 0.54, 0.24, 0.32, '#FFF6E0');
    shine(c, s, 0.42, 0.38, 0.06);
  },
  fish: (c, s) => {
    poly(c, s, [[0.7, 0.5], [0.9, 0.34], [0.9, 0.66]], '#FF8A3D');
    ellipse(c, s, 0.45, 0.5, 0.3, 0.2, '#FF9F1C');
    eyes(c, s, 0.3, 0.3, 0.46, 0.035);
    line(c, s, [[0.5, 0.34], [0.5, 0.66]], '#E8832A', 0.02);
  },
  grapes: (c, s) => {
    const pts = [[0.4, 0.36], [0.6, 0.36], [0.5, 0.36], [0.45, 0.5], [0.55, 0.5], [0.35, 0.5], [0.65, 0.5], [0.4, 0.64], [0.6, 0.64], [0.5, 0.78]];
    line(c, s, [[0.5, 0.3], [0.52, 0.15]], '#7A4A2A', 0.035);
    ellipse(c, s, 0.62, 0.2, 0.09, 0.05, '#3CC46B', 0.3);
    for (const [x, y] of pts) ellipse(c, s, x, y, 0.085, 0.085, '#9B5DE5');
  },
  hat: (c, s) => {
    ellipse(c, s, 0.5, 0.66, 0.4, 0.1, '#3A86FF');
    rrect(c, s, 0.28, 0.3, 0.44, 0.36, 0.08, '#3A86FF');
    c.fillStyle = '#FFD23F';
    c.fillRect(0.29 * s, 0.55 * s, 0.42 * s, 0.08 * s);
  },
  igloo: (c, s) => {
    style(c, s, '#EAF6FF');
    c.beginPath();
    c.arc(0.5 * s, 0.72 * s, 0.34 * s, Math.PI, 0);
    c.closePath();
    c.fill();
    c.stroke();
    style(c, s, '#5B6B8C');
    c.beginPath();
    c.arc(0.5 * s, 0.72 * s, 0.11 * s, Math.PI, 0);
    c.closePath();
    c.fill();
    c.stroke();
    for (const y of [0.5, 0.61]) line(c, s, [[0.2, y], [0.8, y]], '#9CC3E6', 0.015);
  },
  juice: (c, s) => {
    rrect(c, s, 0.3, 0.3, 0.4, 0.5, 0.05, '#FF9F1C');
    rrect(c, s, 0.36, 0.45, 0.28, 0.2, 0.04, '#FFF');
    ellipse(c, s, 0.5, 0.55, 0.07, 0.07, '#FF8A3D');
    line(c, s, [[0.6, 0.3], [0.66, 0.12]], '#FF5D8F', 0.04);
  },
  kite: (c, s) => {
    poly(c, s, [[0.5, 0.1], [0.75, 0.4], [0.5, 0.7], [0.25, 0.4]], '#FF5D73');
    poly(c, s, [[0.5, 0.1], [0.75, 0.4], [0.5, 0.4]], '#FFD23F');
    poly(c, s, [[0.5, 0.4], [0.25, 0.4], [0.5, 0.7]], '#FFD23F');
    line(c, s, [[0.5, 0.7], [0.45, 0.8], [0.55, 0.86], [0.48, 0.95]], INK, 0.014);
  },
  leaf: (c, s) => {
    ellipse(c, s, 0.5, 0.48, 0.18, 0.32, '#2EC27E', 0.6);
    line(c, s, [[0.3, 0.72], [0.68, 0.26]], '#1E8F5A', 0.02);
    line(c, s, [[0.24, 0.8], [0.32, 0.7]], '#7A4A2A', 0.03);
  },
  moon: (c, s) => {
    style(c, s, '#FFE066');
    c.beginPath();
    c.arc(0.5 * s, 0.5 * s, 0.32 * s, 0.6, Math.PI * 2 - 0.6, false);
    c.arc(0.66 * s, 0.42 * s, 0.24 * s, Math.PI * 2 - 0.9, 0.9, true);
    c.closePath();
    c.fill();
    c.stroke();
    eyes(c, s, 0.32, 0.32, 0.46, 0.025);
  },
  nest: (c, s) => {
    ellipse(c, s, 0.42, 0.5, 0.09, 0.12, '#BDE0FE');
    ellipse(c, s, 0.58, 0.5, 0.09, 0.12, '#BDE0FE');
    style(c, s, '#A66A3A');
    c.beginPath();
    c.ellipse(0.5 * s, 0.6 * s, 0.34 * s, 0.17 * s, 0, 0, Math.PI);
    c.lineTo(0.16 * s, 0.6 * s);
    c.fill();
    c.stroke();
    for (const y of [0.64, 0.7]) line(c, s, [[0.2, y], [0.8, y]], '#7A4A2A', 0.015);
  },
  octopus: (c, s) => {
    for (let i = 0; i < 6; i++) {
      const x = 0.24 + i * 0.104;
      line(c, s, [[x, 0.55], [x - 0.03, 0.72], [x + 0.03, 0.85]], '#9B5DE5', 0.06);
    }
    ellipse(c, s, 0.5, 0.42, 0.28, 0.24, '#B388FF');
    eyes(c, s, 0.41, 0.59, 0.42);
    smile(c, s, 0.5, 0.48, 0.06);
  },
  panda: (c, s) => {
    ellipse(c, s, 0.27, 0.27, 0.1, 0.1, INK);
    ellipse(c, s, 0.73, 0.27, 0.1, 0.1, INK);
    ellipse(c, s, 0.5, 0.52, 0.32, 0.29, '#FFFFFF');
    ellipse(c, s, 0.39, 0.48, 0.08, 0.1, INK, 0.5);
    ellipse(c, s, 0.61, 0.48, 0.08, 0.1, INK, -0.5);
    eyes(c, s, 0.39, 0.61, 0.48, 0.025);
    ellipse(c, s, 0.5, 0.6, 0.05, 0.035, INK);
    smile(c, s, 0.5, 0.62, 0.06);
  },
  queen: (c, s) => {
    poly(c, s, [[0.2, 0.7], [0.2, 0.35], [0.35, 0.5], [0.5, 0.25], [0.65, 0.5], [0.8, 0.35], [0.8, 0.7]], '#FFD23F');
    for (const x of [0.2, 0.5, 0.8]) ellipse(c, s, x, x === 0.5 ? 0.23 : 0.33, 0.05, 0.05, '#FF5D8F');
    ellipse(c, s, 0.5, 0.6, 0.06, 0.06, '#3A86FF');
  },
  rainbow: (c, s) => {
    const cols = ['#FF5D73', '#FF9F1C', '#FFD23F', '#2EC27E', '#3A86FF', '#9B5DE5'];
    cols.forEach((col, i) => {
      c.strokeStyle = col;
      c.lineWidth = s * 0.05;
      c.beginPath();
      c.arc(0.5 * s, 0.72 * s, (0.4 - i * 0.05) * s, Math.PI, 0);
      c.stroke();
    });
    ellipse(c, s, 0.16, 0.72, 0.1, 0.06, '#FFFFFF');
    ellipse(c, s, 0.84, 0.72, 0.1, 0.06, '#FFFFFF');
  },
  sun: (c, s) => {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      line(c, s, [[0.5 + Math.cos(a) * 0.28, 0.5 + Math.sin(a) * 0.28], [0.5 + Math.cos(a) * 0.4, 0.5 + Math.sin(a) * 0.4]], '#FF9F1C', 0.04);
    }
    ellipse(c, s, 0.5, 0.5, 0.24, 0.24, '#FFD23F');
    eyes(c, s, 0.42, 0.58, 0.47, 0.03);
    smile(c, s, 0.5, 0.52, 0.08);
  },
  tree: (c, s) => {
    rrect(c, s, 0.44, 0.55, 0.12, 0.33, 0.03, '#A66A3A');
    ellipse(c, s, 0.5, 0.4, 0.28, 0.25, '#2EC27E');
    ellipse(c, s, 0.4, 0.42, 0.05, 0.05, '#FF4D5E');
    ellipse(c, s, 0.6, 0.34, 0.05, 0.05, '#FF4D5E');
  },
  umbrella: (c, s) => {
    style(c, s, '#FF5D8F');
    c.beginPath();
    c.arc(0.5 * s, 0.5 * s, 0.36 * s, Math.PI, 0);
    c.closePath();
    c.fill();
    c.stroke();
    line(c, s, [[0.5, 0.5], [0.5, 0.8], [0.43, 0.84], [0.4, 0.78]], INK, 0.03);
  },
  van: (c, s) => {
    rrect(c, s, 0.12, 0.32, 0.76, 0.36, 0.08, '#4CC9F0');
    rrect(c, s, 0.6, 0.38, 0.2, 0.14, 0.03, '#EAF6FF');
    rrect(c, s, 0.2, 0.38, 0.3, 0.14, 0.03, '#EAF6FF');
    ellipse(c, s, 0.3, 0.7, 0.08, 0.08, '#3A3A4A');
    ellipse(c, s, 0.7, 0.7, 0.08, 0.08, '#3A3A4A');
  },
  watermelon: (c, s) => {
    style(c, s, '#2EC27E');
    c.beginPath();
    c.arc(0.5 * s, 0.38 * s, 0.38 * s, 0, Math.PI);
    c.closePath();
    c.fill();
    c.stroke();
    style(c, s, '#FF5D73');
    c.beginPath();
    c.arc(0.5 * s, 0.38 * s, 0.31 * s, 0, Math.PI);
    c.closePath();
    c.fill();
    for (const [x, y] of [[0.38, 0.48], [0.5, 0.56], [0.62, 0.48], [0.44, 0.62], [0.56, 0.62]]) ellipse(c, s, x, y, 0.015, 0.025, INK);
  },
  xylophone: (c, s) => {
    const cols = ['#FF5D73', '#FF9F1C', '#FFD23F', '#2EC27E', '#3A86FF'];
    cols.forEach((col, i) => rrect(c, s, 0.16 + i * 0.14, 0.3 + i * 0.03, 0.11, 0.42 - i * 0.06, 0.03, col));
    line(c, s, [[0.62, 0.2], [0.82, 0.08]], '#A66A3A', 0.025);
    ellipse(c, s, 0.6, 0.21, 0.04, 0.04, '#FF5D8F');
  },
  'yo-yo': (c, s) => {
    line(c, s, [[0.5, 0.05], [0.5, 0.3]], INK, 0.015);
    ellipse(c, s, 0.5, 0.55, 0.26, 0.26, '#FF5D73');
    ellipse(c, s, 0.5, 0.55, 0.1, 0.1, '#FFD23F');
    shine(c, s, 0.42, 0.42, 0.05);
  },
  zebra: (c, s) => {
    ellipse(c, s, 0.5, 0.5, 0.24, 0.32, '#FFFFFF');
    for (const y of [0.3, 0.4, 0.5]) {
      line(c, s, [[0.28, y], [0.38, y + 0.03]], INK, 0.03);
      line(c, s, [[0.72, y], [0.62, y + 0.03]], INK, 0.03);
    }
    ellipse(c, s, 0.5, 0.7, 0.17, 0.12, '#CFC6D8');
    eyes(c, s, 0.41, 0.59, 0.42, 0.03);
    ellipse(c, s, 0.44, 0.72, 0.02, 0.02, INK);
    ellipse(c, s, 0.56, 0.72, 0.02, 0.02, INK);
    poly(c, s, [[0.34, 0.22], [0.3, 0.06], [0.42, 0.18]], '#FFFFFF');
    poly(c, s, [[0.66, 0.22], [0.7, 0.06], [0.58, 0.18]], '#FFFFFF');
  },
};

export function drawPicture(c: Ctx, word: string, size: number, x = 0, y = 0): void {
  c.save();
  c.translate(x, y);
  (DRAW[word] ?? DRAW.apple)(c, size);
  c.restore();
}

export const PICTURE_WORDS = Object.keys(DRAW);
