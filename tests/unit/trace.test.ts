import { describe, expect, it } from 'vitest';
import { advance, LOWER, pickTraceLetters, resample, strokeDone, strokesFor, UPPER } from '../../src/explorers/abc/strokes';

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

describe('letter tracing paths', () => {
  it('has strokes for every upper and lower case letter, inside the box', () => {
    for (const l of ABC) {
      for (const ch of [l, l.toLowerCase()]) {
        const strokes = strokesFor(ch);
        expect(strokes.length, ch).toBeGreaterThan(0);
        for (const s of strokes) {
          expect(s.length, ch).toBeGreaterThanOrEqual(2);
          for (const [x, y] of s) {
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThanOrEqual(100);
            expect(y).toBeGreaterThanOrEqual(0);
            expect(y).toBeLessThanOrEqual(125);
          }
        }
      }
    }
    expect(Object.keys(UPPER)).toHaveLength(26);
    expect(Object.keys(LOWER)).toHaveLength(26);
  });

  it('resamples evenly and keeps both ends', () => {
    const pts = resample([[0, 0], [10, 0]], 2.5);
    expect(pts[0]).toEqual([0, 0]);
    expect(pts[pts.length - 1]).toEqual([10, 0]);
    expect(pts.length).toBe(5);
  });

  it('advances only while the finger stays near the path, never jumping across', () => {
    const pts = resample([[0, 0], [50, 0]], 2.5);
    expect(advance(pts, 0, 5, 2)).toBeGreaterThan(0);
    expect(advance(pts, 0, 45, 0)).toBe(0); // too far ahead
    expect(advance(pts, 0, 5, 40)).toBe(0); // off the path
    let i = 0;
    for (let x = 0; x <= 50; x += 3) i = advance(pts, i, x, 3);
    expect(strokeDone(pts, i)).toBe(true);
  });

  it('a dot is finished by one touch', () => {
    const dot = resample(strokesFor('i')[1]);
    expect(strokeDone(dot, 0)).toBe(true);
  });

  it('picks untraced letters first, in alphabet order', () => {
    expect(pickTraceLetters([])).toEqual(['A', 'B', 'C']);
    expect(pickTraceLetters(['A', 'C'])).toEqual(['B', 'D', 'E']);
    const all = pickTraceLetters(ABC);
    expect(all).toHaveLength(3);
    expect(new Set(all).size).toBe(3);
  });
});
