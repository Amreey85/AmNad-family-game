/** Small canvas illustrations for buttons (no text needed to understand them). */
import { drawPicture } from '../abc/pictures';

export type Painter = (c: CanvasRenderingContext2D, s: number) => void;

export function canvasArt(paint: Painter, size = 160): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const c = cv.getContext('2d');
  if (c) paint(c, size);
  cv.className = 'art';
  return cv;
}

const INK = '#2A1E3B';

function rounded(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function block(c: CanvasRenderingContext2D, x: number, y: number, s: number, colour: string, ch: string): void {
  rounded(c, x, y, s, s, s * 0.14);
  c.fillStyle = colour;
  c.fill();
  c.lineWidth = s * 0.06;
  c.strokeStyle = INK;
  c.stroke();
  c.font = `${Math.round(s * 0.68)}px "Titan One", system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = s * 0.08;
  c.lineJoin = 'round';
  c.strokeText(ch, x + s / 2, y + s * 0.56);
  c.fillStyle = '#FFFFFF';
  c.fillText(ch, x + s / 2, y + s * 0.56);
}

export const paintGarden: Painter = (c, s) => {
  block(c, s * 0.08, s * 0.44, s * 0.42, '#FF5D73', 'A');
  block(c, s * 0.5, s * 0.44, s * 0.42, '#3A86FF', 'B');
  block(c, s * 0.29, s * 0.05, s * 0.42, '#FFC233', 'C');
};

export function paintBalloon(c: CanvasRenderingContext2D, s: number, x: number, y: number, r: number, colour: string, ch = ''): void {
  c.strokeStyle = '#8A7FA0';
  c.lineWidth = s * 0.015;
  c.beginPath();
  c.moveTo(x, y + r * 1.15);
  c.quadraticCurveTo(x + r * 0.3, y + r * 1.8, x - r * 0.1, y + r * 2.4);
  c.stroke();
  c.fillStyle = colour;
  c.beginPath();
  c.ellipse(x, y, r, r * 1.18, 0, 0, Math.PI * 2);
  c.fill();
  c.lineWidth = s * 0.03;
  c.strokeStyle = INK;
  c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.55)';
  c.beginPath();
  c.ellipse(x - r * 0.38, y - r * 0.45, r * 0.18, r * 0.3, -0.5, 0, Math.PI * 2);
  c.fill();
  if (ch) {
    c.font = `${Math.round(r * 1.1)}px "Titan One", system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#FFFFFF';
    c.lineWidth = r * 0.14;
    c.strokeText(ch, x, y + r * 0.08);
    c.fillText(ch, x, y + r * 0.08);
  }
}

export const paintHunt: Painter = (c, s) => {
  paintBalloon(c, s, s * 0.3, s * 0.36, s * 0.2, '#FF5D73', 'a');
  paintBalloon(c, s, s * 0.7, s * 0.3, s * 0.2, '#2EC27E', 'B');
};

export const paintPicnic: Painter = (c, s) => {
  // Basket with an apple.
  c.fillStyle = '#D9A066';
  rounded(c, s * 0.14, s * 0.5, s * 0.72, s * 0.36, s * 0.08);
  c.fill();
  c.lineWidth = s * 0.03;
  c.strokeStyle = INK;
  c.stroke();
  c.strokeStyle = '#B37A44';
  c.lineWidth = s * 0.05;
  c.beginPath();
  c.arc(s * 0.5, s * 0.52, s * 0.28, Math.PI, 0);
  c.stroke();
  c.strokeStyle = 'rgba(0,0,0,0.15)';
  c.lineWidth = s * 0.02;
  for (let i = 1; i < 4; i++) {
    c.beginPath();
    c.moveTo(s * 0.14, s * (0.5 + i * 0.09));
    c.lineTo(s * 0.86, s * (0.5 + i * 0.09));
    c.stroke();
  }
  drawPicture(c, 'apple', s * 0.38, s * 0.31, s * 0.2);
};

export function pictureCanvas(word: string, size = 200): HTMLCanvasElement {
  return canvasArt((c, s) => drawPicture(c, word, s), size);
}

// ---------------------------------------------------------------- Number Kingdom, Animal Safari, Letter Lane

function outline(c: CanvasRenderingContext2D, s: number, w = 0.03): void {
  c.lineWidth = s * w;
  c.strokeStyle = INK;
  c.lineJoin = 'round';
  c.stroke();
}

function bigGlyph(c: CanvasRenderingContext2D, ch: string, x: number, y: number, size: number, fill = '#FFFFFF'): void {
  c.font = `${Math.round(size)}px "Titan One", system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = size * 0.14;
  c.strokeStyle = INK;
  c.strokeText(ch, x, y);
  c.fillStyle = fill;
  c.fillText(ch, x, y);
}

function cupcake(c: CanvasRenderingContext2D, s: number, x: number, y: number, r: number, cup: string, icing: string): void {
  c.beginPath();
  c.moveTo(x - r, y);
  c.lineTo(x + r, y);
  c.lineTo(x + r * 0.72, y + r * 0.95);
  c.lineTo(x - r * 0.72, y + r * 0.95);
  c.closePath();
  c.fillStyle = cup;
  c.fill();
  outline(c, s, 0.022);
  c.beginPath();
  c.ellipse(x, y - r * 0.12, r * 1.08, r * 0.62, 0, Math.PI, 0);
  c.ellipse(x, y - r * 0.05, r * 1.08, r * 0.2, 0, 0, Math.PI);
  c.fillStyle = icing;
  c.fill();
  outline(c, s, 0.022);
  c.beginPath();
  c.arc(x, y - r * 0.82, r * 0.22, 0, Math.PI * 2);
  c.fillStyle = '#FF2E4D';
  c.fill();
  outline(c, s, 0.018);
}

export const paintCount: Painter = (c, s) => {
  c.beginPath();
  c.ellipse(s * 0.5, s * 0.74, s * 0.4, s * 0.12, 0, 0, Math.PI * 2);
  c.fillStyle = '#FFFFFF';
  c.fill();
  outline(c, s);
  cupcake(c, s, s * 0.3, s * 0.6, s * 0.14, '#FF5D73', '#FFE3F0');
  cupcake(c, s, s * 0.52, s * 0.62, s * 0.14, '#3A86FF', '#FFF3B8');
  cupcake(c, s, s * 0.74, s * 0.6, s * 0.14, '#2EC27E', '#E8DBFF');
  bigGlyph(c, '3', s * 0.52, s * 0.22, s * 0.3, '#FF7EB6');
};

function shapePath(c: CanvasRenderingContext2D, kind: 'circle' | 'square' | 'triangle' | 'star' | 'heart', x: number, y: number, r: number): void {
  c.beginPath();
  if (kind === 'circle') c.arc(x, y, r, 0, Math.PI * 2);
  else if (kind === 'square') rounded(c, x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7, r * 0.2);
  else if (kind === 'triangle') {
    c.moveTo(x, y - r);
    c.lineTo(x + r * 0.95, y + r * 0.7);
    c.lineTo(x - r * 0.95, y + r * 0.7);
    c.closePath();
  } else if (kind === 'star') {
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? r * 0.46 : r;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      if (i === 0) c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      else c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.closePath();
  } else {
    for (let i = 0; i <= 40; i++) {
      const t = (i / 40) * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      const px = x + hx * r * 0.06;
      const py = y - hy * r * 0.06 + r * 0.1;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
  }
}

export const paintShapes: Painter = (c, s) => {
  rounded(c, s * 0.1, s * 0.52, s * 0.8, s * 0.32, s * 0.06);
  c.fillStyle = '#FFD23F';
  c.fill();
  outline(c, s);
  const holes: ['circle' | 'square' | 'triangle', number][] = [['circle', 0.27], ['square', 0.5], ['triangle', 0.73]];
  for (const [k, x] of holes) {
    shapePath(c, k, s * x, s * 0.64, s * 0.075);
    c.fillStyle = '#5A3A86';
    c.fill();
  }
  shapePath(c, 'star', s * 0.36, s * 0.27, s * 0.16);
  c.fillStyle = '#FF5D73';
  c.fill();
  outline(c, s);
  shapePath(c, 'heart', s * 0.68, s * 0.27, s * 0.14);
  c.fillStyle = '#9B5DE5';
  c.fill();
  outline(c, s);
};

function bubble(c: CanvasRenderingContext2D, s: number, x: number, y: number, r: number, tint: string, ch: string): void {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  const g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(1, tint);
  c.fillStyle = g;
  c.fill();
  outline(c, s, 0.022);
  c.beginPath();
  c.ellipse(x - r * 0.4, y - r * 0.45, r * 0.14, r * 0.24, -0.6, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,255,255,0.85)';
  c.fill();
  bigGlyph(c, ch, x, y + r * 0.06, r * 1.05);
}

export const paintBubbles: Painter = (c, s) => {
  bubble(c, s, s * 0.3, s * 0.62, s * 0.2, '#7FD8FF', '2');
  bubble(c, s, s * 0.68, s * 0.42, s * 0.24, '#FFB3E6', '5');
  bubble(c, s, s * 0.36, s * 0.24, s * 0.13, '#B8F2A0', '1');
};

export const paintLane: Painter = (c, s) => {
  // A road running into the distance with a letter present on it.
  c.beginPath();
  c.moveTo(s * 0.4, s * 0.12);
  c.lineTo(s * 0.6, s * 0.12);
  c.lineTo(s * 0.94, s * 0.94);
  c.lineTo(s * 0.06, s * 0.94);
  c.closePath();
  c.fillStyle = '#F3E2B8';
  c.fill();
  outline(c, s);
  c.strokeStyle = '#FFFFFF';
  c.lineWidth = s * 0.025;
  c.setLineDash([s * 0.06, s * 0.05]);
  for (const k of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * (0.5 + k * 0.035), s * 0.14);
    c.lineTo(s * (0.5 + k * 0.15), s * 0.92);
    c.stroke();
  }
  c.setLineDash([]);
  block(c, s * 0.34, s * 0.46, s * 0.32, '#FF9F1C', 'L');
  c.fillStyle = '#FFFFFF';
  c.fillRect(s * 0.485, s * 0.46, s * 0.03, s * 0.32);
};

/** A friendly round animal face, for game cards and the sticker book. */
export function paintAnimalFace(c: CanvasRenderingContext2D, s: number, id: string, x = s / 2, y = s / 2, r = s * 0.34): void {
  const pal: Record<string, [string, string, string]> = {
    lion: ['#FFC15E', '#E8973A', '#FFE9C2'],
    elephant: ['#A9B7D6', '#8797BD', '#D9E1F2'],
    giraffe: ['#FFD46B', '#C98A3B', '#FFF0C2'],
    zebra: ['#FFFFFF', '#2A2238', '#F2EEF8'],
    monkey: ['#A86E45', '#7E4E2E', '#F2C9A0'],
    hippo: ['#B79AD8', '#9479BD', '#E6D8F5'],
    parrot: ['#FF4D5E', '#D93245', '#FFD23F'],
    frog: ['#7AD65B', '#4DB33A', '#E8F7B0'],
  };
  const [fur, dark, belly] = pal[id] ?? pal.lion;
  const circle = (cx: number, cy: number, rr: number, fill: string, line = true) => {
    c.beginPath();
    c.arc(cx, cy, rr, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
    if (line) outline(c, s, 0.022);
  };
  if (id === 'lion') for (let i = 0; i < 12; i++) circle(x + Math.cos((i / 12) * Math.PI * 2) * r * 0.95, y + Math.sin((i / 12) * Math.PI * 2) * r * 0.95, r * 0.32, i % 2 ? dark : '#C9672B');
  if (id === 'elephant') for (const k of [-1, 1]) circle(x + k * r * 0.95, y - r * 0.05, r * 0.55, fur);
  if (id === 'monkey') for (const k of [-1, 1]) circle(x + k * r * 0.95, y, r * 0.3, belly);
  if (id === 'giraffe') for (const k of [-1, 1]) circle(x + k * r * 0.4, y - r * 1.02, r * 0.14, dark);
  if (id === 'frog') for (const k of [-1, 1]) circle(x + k * r * 0.5, y - r * 0.72, r * 0.36, fur);
  if (id === 'hippo' || id === 'zebra') for (const k of [-1, 1]) circle(x + k * r * 0.62, y - r * 0.78, r * 0.2, id === 'zebra' ? '#FFFFFF' : dark);
  circle(x, y, r, fur);
  if (id === 'zebra') {
    c.save();
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.clip();
    c.fillStyle = dark;
    for (let i = -2; i <= 2; i++) c.fillRect(x + i * r * 0.42 - r * 0.07, y - r, r * 0.14, r * 0.8);
    c.restore();
  }
  if (id === 'giraffe') for (let i = 0; i < 4; i++) circle(x + Math.cos(i * 1.9) * r * 0.55, y - r * 0.2 + Math.sin(i * 1.9) * r * 0.4, r * 0.12, dark, false);
  // Muzzle, eyes, smile.
  if (id === 'parrot') {
    c.beginPath();
    c.moveTo(x - r * 0.22, y + r * 0.05);
    c.quadraticCurveTo(x, y + r * 0.7, x + r * 0.22, y + r * 0.05);
    c.closePath();
    c.fillStyle = belly;
    c.fill();
    outline(c, s, 0.02);
  } else {
    c.beginPath();
    c.ellipse(x, y + r * 0.32, r * (id === 'hippo' ? 0.66 : 0.46), r * 0.34, 0, 0, Math.PI * 2);
    c.fillStyle = id === 'zebra' ? '#3B3150' : belly;
    c.fill();
    outline(c, s, 0.02);
  }
  const eyeY = id === 'frog' ? y - r * 0.72 : y - r * 0.16;
  const eyeX = id === 'frog' ? r * 0.5 : r * 0.3;
  for (const k of [-1, 1]) {
    circle(x + k * eyeX, eyeY, r * 0.15, '#FFFFFF', false);
    circle(x + k * eyeX, eyeY + r * 0.02, r * 0.1, INK, false);
    circle(x + k * eyeX - r * 0.03, eyeY - r * 0.03, r * 0.035, '#FFFFFF', false);
  }
  if (id !== 'parrot') {
    c.beginPath();
    c.arc(x, y + r * 0.3, r * 0.18, 0.15 * Math.PI, 0.85 * Math.PI);
    c.lineWidth = s * 0.02;
    c.strokeStyle = INK;
    c.stroke();
  }
}

export const paintHello: Painter = (c, s) => {
  paintAnimalFace(c, s, 'elephant', s * 0.3, s * 0.62, s * 0.2);
  paintAnimalFace(c, s, 'lion', s * 0.7, s * 0.58, s * 0.18);
  paintAnimalFace(c, s, 'frog', s * 0.5, s * 0.3, s * 0.15);
};

export const paintSounds: Painter = (c, s) => {
  paintAnimalFace(c, s, 'monkey', s * 0.36, s * 0.56, s * 0.22);
  c.strokeStyle = INK;
  c.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.arc(s * 0.6, s * 0.5, s * (0.1 + i * 0.1), -0.7, 0.7);
    c.lineWidth = s * 0.035;
    c.strokeStyle = ['#2EC27E', '#FFC233', '#FF5D73'][i];
    c.stroke();
  }
  c.lineCap = 'butt';
};

export const paintHide: Painter = (c, s) => {
  paintAnimalFace(c, s, 'giraffe', s * 0.5, s * 0.36, s * 0.17);
  const puffs: [number, number, number][] = [[0.3, 0.66, 0.2], [0.7, 0.66, 0.2], [0.5, 0.58, 0.22], [0.5, 0.76, 0.2]];
  for (const [x, y, r] of puffs) {
    c.beginPath();
    c.arc(s * x, s * y, s * r, 0, Math.PI * 2);
    c.fillStyle = '#4DB860';
    c.fill();
    outline(c, s, 0.024);
  }
  for (const [x, y] of [[0.28, 0.6], [0.6, 0.7], [0.45, 0.82]]) {
    c.beginPath();
    c.arc(s * x, s * y, s * 0.035, 0, Math.PI * 2);
    c.fillStyle = '#FF5D73';
    c.fill();
  }
};

export function animalCanvas(id: string, size = 120): HTMLCanvasElement {
  return canvasArt((c, s) => paintAnimalFace(c, s, id), size);
}

export const paintTrace: Painter = (c, s) => {
  // A big dotted letter with a green start dot and a crayon following it.
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = '#E4D8F5';
  c.lineWidth = s * 0.16;
  c.beginPath();
  c.moveTo(s * 0.3, s * 0.82);
  c.lineTo(s * 0.5, s * 0.16);
  c.lineTo(s * 0.7, s * 0.82);
  c.moveTo(s * 0.37, s * 0.6);
  c.lineTo(s * 0.63, s * 0.6);
  c.stroke();
  c.strokeStyle = '#9B5DE5';
  c.lineWidth = s * 0.11;
  c.beginPath();
  c.moveTo(s * 0.5, s * 0.16);
  c.lineTo(s * 0.33, s * 0.72);
  c.stroke();
  c.setLineDash([s * 0.035, s * 0.05]);
  c.strokeStyle = '#8A7FA0';
  c.lineWidth = s * 0.02;
  c.beginPath();
  c.moveTo(s * 0.5, s * 0.16);
  c.lineTo(s * 0.7, s * 0.82);
  c.stroke();
  c.setLineDash([]);
  c.fillStyle = '#2EC27E';
  c.beginPath();
  c.arc(s * 0.5, s * 0.16, s * 0.07, 0, Math.PI * 2);
  c.fill();
  c.lineWidth = s * 0.02;
  c.strokeStyle = '#FFFFFF';
  c.stroke();
  // Crayon.
  c.save();
  c.translate(s * 0.33, s * 0.72);
  c.rotate(-0.6);
  c.fillStyle = '#FF7EB6';
  c.fillRect(-s * 0.05, s * 0.02, s * 0.1, s * 0.22);
  c.fillStyle = '#FFD6E8';
  c.beginPath();
  c.moveTo(-s * 0.05, s * 0.02);
  c.lineTo(0, -s * 0.06);
  c.lineTo(s * 0.05, s * 0.02);
  c.closePath();
  c.fill();
  c.lineWidth = s * 0.018;
  c.strokeStyle = INK;
  c.strokeRect(-s * 0.05, s * 0.02, s * 0.1, s * 0.22);
  c.restore();
};

// ------------------------------------------------------------- Little Town cards

function blob(c: CanvasRenderingContext2D, s: number, x: number, y: number, rx: number, ry: number, fill: string): void {
  c.beginPath();
  c.ellipse(s * x, s * y, s * rx, s * ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  outline(c, s, 0.022);
}

function rect(c: CanvasRenderingContext2D, s: number, x: number, y: number, w: number, hgt: number, fill: string, r = 0.03): void {
  c.beginPath();
  c.roundRect(s * x, s * y, s * w, s * hgt, s * r);
  c.fillStyle = fill;
  c.fill();
  outline(c, s, 0.022);
}

/** Pet Doctor: a patient puppy face with a plaster and a red cross. */
export const paintVet: Painter = (c, s) => {
  paintAnimalFace(c, s, 'monkey', s * 0.42, s * 0.56, s * 0.24);
  c.save();
  c.translate(s * 0.52, s * 0.72);
  c.rotate(-0.4);
  rect(c, s, -0.12, -0.04, 0.24, 0.08, '#FFC9A3', 0.03);
  c.restore();
  rect(c, s, 0.66, 0.14, 0.24, 0.24, '#FFFFFF', 0.05);
  c.fillStyle = '#FF5D73';
  c.fillRect(s * 0.75, s * 0.18, s * 0.06, s * 0.16);
  c.fillRect(s * 0.7, s * 0.23, s * 0.16, s * 0.06);
};

/** Brush Teeth: a big smile with a toothbrush and bubbles. */
export const paintTeeth: Painter = (c, s) => {
  blob(c, s, 0.45, 0.55, 0.3, 0.2, '#FF7E9E');
  c.fillStyle = '#FFFFFF';
  for (let i = 0; i < 5; i++) c.fillRect(s * (0.27 + i * 0.075), s * 0.44, s * 0.065, s * 0.08);
  for (let i = 0; i < 5; i++) c.fillRect(s * (0.27 + i * 0.075), s * 0.6, s * 0.065, s * 0.07);
  c.save();
  c.translate(s * 0.74, s * 0.34);
  c.rotate(0.7);
  rect(c, s, -0.03, -0.02, 0.06, 0.34, '#2EC27E', 0.03);
  rect(c, s, -0.045, -0.1, 0.09, 0.1, '#7FD8FF', 0.02);
  c.restore();
  for (const [x, y, r] of [[0.2, 0.25, 0.05], [0.32, 0.17, 0.035], [0.5, 0.22, 0.04]]) blob(c, s, x, y, r, r, '#E6F7FF');
};

/** Bake a Cake: a pink layer cake with strawberries. */
export const paintBake: Painter = (c, s) => {
  rect(c, s, 0.2, 0.5, 0.6, 0.26, '#F7C58B', 0.04);
  rect(c, s, 0.26, 0.34, 0.48, 0.18, '#FF9EBB', 0.04);
  c.fillStyle = '#FFFFFF';
  c.fillRect(s * 0.21, s * 0.5, s * 0.58, s * 0.04);
  for (const x of [0.33, 0.5, 0.67]) blob(c, s, x, 0.3, 0.045, 0.055, '#FF3355');
  blob(c, s, 0.5, 0.82, 0.38, 0.05, '#FFFFFF');
};

/** Bedtime: a moon, stars and a sleepy pillow. */
export const paintBed: Painter = (c, s) => {
  c.beginPath();
  c.arc(s * 0.36, s * 0.36, s * 0.2, 0, Math.PI * 2);
  c.fillStyle = '#FFD23F';
  c.fill();
  outline(c, s, 0.022);
  c.beginPath();
  c.arc(s * 0.45, s * 0.3, s * 0.18, 0, Math.PI * 2);
  c.fillStyle = '#9B5DE5';
  c.fill();
  for (const [x, y] of [[0.7, 0.2], [0.8, 0.4], [0.62, 0.42]]) blob(c, s, x, y, 0.03, 0.03, '#FFF6B0');
  rect(c, s, 0.16, 0.62, 0.68, 0.2, '#FFFFFF', 0.08);
  c.strokeStyle = INK;
  c.lineWidth = s * 0.02;
  c.beginPath();
  c.arc(s * 0.42, s * 0.71, s * 0.04, 0.1 * Math.PI, 0.9 * Math.PI);
  c.moveTo(s * 0.62, s * 0.71);
  c.arc(s * 0.58, s * 0.71, s * 0.04, 0.1 * Math.PI, 0.9 * Math.PI);
  c.stroke();
};

// ------------------------------------------------------------- Ocean, Art Studio, Music cards

function fishShape(c: CanvasRenderingContext2D, s: number, x: number, y: number, r: number, fill: string, flip = false): void {
  c.save();
  c.translate(s * x, s * y);
  if (flip) c.scale(-1, 1);
  c.beginPath();
  c.moveTo(-s * r * 0.9, 0);
  c.lineTo(-s * r * 1.5, -s * r * 0.55);
  c.lineTo(-s * r * 1.5, s * r * 0.55);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  outline(c, s, 0.02);
  c.beginPath();
  c.ellipse(0, 0, s * r, s * r * 0.68, 0, 0, Math.PI * 2);
  c.fill();
  outline(c, s, 0.02);
  c.beginPath();
  c.arc(s * r * 0.45, -s * r * 0.15, s * r * 0.16, 0, Math.PI * 2);
  c.fillStyle = INK;
  c.fill();
  c.restore();
}

/** Say Hello: a smiling crab and a starfish on sand. */
export const paintSea: Painter = (c, s) => {
  blob(c, s, 0.5, 0.84, 0.44, 0.1, '#FFE3A3');
  for (const x of [0.22, 0.78]) blob(c, s, x, 0.42, 0.09, 0.08, '#FF6F5E');
  blob(c, s, 0.5, 0.6, 0.26, 0.18, '#FF6F5E');
  for (const x of [0.42, 0.58]) {
    blob(c, s, x, 0.36, 0.05, 0.05, '#FFFFFF');
    blob(c, s, x, 0.37, 0.022, 0.022, INK);
  }
  c.strokeStyle = INK;
  c.lineWidth = s * 0.02;
  c.beginPath();
  c.arc(s * 0.5, s * 0.6, s * 0.08, 0.15 * Math.PI, 0.85 * Math.PI);
  c.stroke();
  c.fillStyle = '#FFC233';
  shapePath(c, 'star', s * 0.84, s * 0.82, s * 0.09);
  c.fill();
  outline(c, s, 0.018);
};

/** Colour Fish: three fish of different colours. */
export const paintFish: Painter = (c, s) => {
  fishShape(c, s, 0.36, 0.3, 0.16, '#FF5D73');
  fishShape(c, s, 0.66, 0.52, 0.16, '#FFD23F', true);
  fishShape(c, s, 0.38, 0.76, 0.16, '#3A86FF');
};

/** Beach Clean-up: a green bin with a bottle going in. */
export const paintClean: Painter = (c, s) => {
  rect(c, s, 0.3, 0.42, 0.4, 0.44, '#2EC27E', 0.05);
  rect(c, s, 0.26, 0.34, 0.48, 0.1, '#1E9E62', 0.04);
  c.save();
  c.translate(s * 0.5, s * 0.64);
  c.strokeStyle = '#FFFFFF';
  c.lineWidth = s * 0.03;
  for (let k = 0; k < 3; k++) {
    c.rotate((Math.PI * 2) / 3);
    c.beginPath();
    c.arc(0, -s * 0.08, s * 0.05, Math.PI, Math.PI * 1.8);
    c.stroke();
  }
  c.restore();
  c.save();
  c.translate(s * 0.72, s * 0.18);
  c.rotate(0.6);
  rect(c, s, -0.05, -0.1, 0.1, 0.2, '#7FD8FF', 0.04);
  rect(c, s, -0.025, -0.15, 0.05, 0.06, '#3A86FF', 0.01);
  c.restore();
};

/** Colouring: an easel with a half-painted flower. */
export const paintColour: Painter = (c, s) => {
  rect(c, s, 0.2, 0.14, 0.6, 0.56, '#FFFFFF', 0.03);
  c.strokeStyle = '#C48A50';
  c.lineWidth = s * 0.04;
  c.beginPath();
  c.moveTo(s * 0.3, s * 0.7);
  c.lineTo(s * 0.22, s * 0.92);
  c.moveTo(s * 0.7, s * 0.7);
  c.lineTo(s * 0.78, s * 0.92);
  c.stroke();
  const pet = ['#FF5D73', '#FFD23F', '#3A86FF', '#9B5DE5', '#FFFFFF'];
  pet.forEach((col, k) => {
    const a = (-90 + 72 * k) * (Math.PI / 180);
    blob(c, s, 0.5 + Math.cos(a) * 0.12, 0.42 + Math.sin(a) * 0.12, 0.07, 0.07, col);
  });
  blob(c, s, 0.5, 0.42, 0.06, 0.06, '#FF9F1C');
};

/** Paint Mix: red and yellow drops making orange. */
export const paintMix: Painter = (c, s) => {
  blob(c, s, 0.28, 0.3, 0.13, 0.13, '#FF4D5E');
  blob(c, s, 0.72, 0.3, 0.13, 0.13, '#FFD23F');
  blob(c, s, 0.5, 0.72, 0.2, 0.15, '#FF8A2A');
  bigGlyph(c, '+', s * 0.5, s * 0.3, s * 0.2);
};

/** Shape Builder: a house made from a square and a triangle. */
export const paintBuild: Painter = (c, s) => {
  c.fillStyle = '#FF9F5A';
  shapePath(c, 'square', s * 0.5, s * 0.64, s * 0.22);
  c.fill();
  outline(c, s, 0.02);
  c.fillStyle = '#FF5D73';
  shapePath(c, 'triangle', s * 0.5, s * 0.3, s * 0.26);
  c.fill();
  outline(c, s, 0.02);
  c.fillStyle = '#7FD8FF';
  shapePath(c, 'circle', s * 0.5, s * 0.64, s * 0.08);
  c.fill();
  outline(c, s, 0.018);
};

/** Copy the Beat: two drums with sticks. */
export const paintDrums: Painter = (c, s) => {
  rect(c, s, 0.12, 0.48, 0.36, 0.34, '#FF5D73', 0.04);
  blob(c, s, 0.3, 0.48, 0.18, 0.06, '#FFF8EC');
  rect(c, s, 0.54, 0.56, 0.32, 0.26, '#3A86FF', 0.04);
  blob(c, s, 0.7, 0.56, 0.16, 0.05, '#FFF8EC');
  c.strokeStyle = '#C48A50';
  c.lineWidth = s * 0.035;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(s * 0.18, s * 0.16);
  c.lineTo(s * 0.32, s * 0.42);
  c.moveTo(s * 0.82, s * 0.2);
  c.lineTo(s * 0.68, s * 0.5);
  c.stroke();
  blob(c, s, 0.18, 0.16, 0.04, 0.04, '#FFD23F');
  blob(c, s, 0.82, 0.2, 0.04, 0.04, '#FFD23F');
};

/** Rainbow Xylophone: eight bars in rainbow colours. */
export const paintXylo: Painter = (c, s) => {
  const cols = ['#FF4D5E', '#FF8A2A', '#FFD23F', '#5ED36A', '#2EC2B0', '#3A86FF', '#7B5CFF', '#D35CFF'];
  cols.forEach((col, i) => rect(c, s, 0.1 + i * 0.1, 0.2 + i * 0.03, 0.08, 0.62 - i * 0.06, col, 0.02));
  blob(c, s, 0.84, 0.16, 0.05, 0.05, '#FF5D73');
};

/** Dance Party: a disco ball with sparkles. */
export const paintDance: Painter = (c, s) => {
  c.strokeStyle = INK;
  c.lineWidth = s * 0.02;
  c.beginPath();
  c.moveTo(s * 0.5, 0);
  c.lineTo(s * 0.5, s * 0.2);
  c.stroke();
  blob(c, s, 0.5, 0.44, 0.24, 0.24, '#D8DFEE');
  c.fillStyle = '#FFFFFF';
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2 === 0) c.fillRect(s * (0.34 + i * 0.065), s * (0.28 + j * 0.065), s * 0.05, s * 0.05);
  const cols = ['#FF5D73', '#FFD23F', '#3A86FF', '#2EC27E'];
  cols.forEach((col, k) => {
    c.fillStyle = col;
    shapePath(c, 'star', s * (0.14 + k * 0.24), s * (0.84 + (k % 2) * 0.04), s * 0.06);
    c.fill();
  });
};
