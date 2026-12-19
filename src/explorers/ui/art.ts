/** Small canvas illustrations for buttons (no text needed to understand them). */
import { drawPicture } from '../abc/pictures';

type Painter = (c: CanvasRenderingContext2D, s: number) => void;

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
