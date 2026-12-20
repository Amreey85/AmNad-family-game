import { describe, expect, it } from 'vitest';
import { rng } from '../../src/explorers/abc/letters';
import { fishQuestion, FISH_COLOURS } from '../../src/explorers/ocean/OceanWorld';
import { BUILDS, buildChoices, mixResult } from '../../src/explorers/art/ArtWorld';
import { floodFill, outlineMask } from '../../src/explorers/art/colouring';
import { danceCalls, DANCE_MOVES, drumPattern, TWINKLE, XYLO_NOTES } from '../../src/explorers/music/MusicWorld';
import { WORLDS } from '../../src/explorers/worlds/registry';
import { LINES } from '../../src/explorers/audio/lines';

describe('Ocean Discovery content', () => {
  it('Colour Fish offers 3 fish first, then 4, always distinct and including the target', () => {
    const r = rng(3);
    for (let i = 0; i < 40; i++) {
      const first = fishQuestion(0, r, 'red');
      expect(first).toHaveLength(3);
      const later = fishQuestion(3, r, 'blue');
      expect(later).toHaveLength(4);
      for (const q of [first, later]) {
        expect(new Set(q).size).toBe(q.length);
        for (const c of q) expect(FISH_COLOURS).toContain(c);
      }
      expect(first).toContain('red');
      expect(later).toContain('blue');
    }
  });
});

describe('Creative Art Studio content', () => {
  it('mixes the three primary pairs, in either order, and nothing else', () => {
    expect(mixResult('red', 'yellow')?.colour).toBe('orange');
    expect(mixResult('yellow', 'red')?.colour).toBe('orange');
    expect(mixResult('blue', 'yellow')?.colour).toBe('green');
    expect(mixResult('red', 'blue')?.colour).toBe('purple');
    expect(mixResult('red', 'red')).toBeNull();
    for (const k of ['mix_ry', 'mix_by', 'mix_rb']) expect(LINES.en[k as keyof typeof LINES.en]).toBeDefined();
  });

  it('build tray always holds the right shape plus two different others', () => {
    const r = rng(9);
    for (const b of BUILDS) for (const p of b.pieces) {
      const c = buildChoices(p.shape, r);
      expect(c).toHaveLength(3);
      expect(c).toContain(p.shape);
      expect(new Set(c).size).toBe(3);
    }
  });

  it('flood fill stays inside the outline and refilling recolours the same region', () => {
    const w = 20;
    const h = 10;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) rgba[(y * w + 10) * 4 + 3] = 255; // vertical wall at x=10
    const mask = outlineMask(rgba, w, h);
    expect(mask[10]).toBe(1);
    expect(mask[0]).toBe(0);
    const img = new Uint8ClampedArray(w * h * 4);
    const regionOf = new Int32Array(w * h).fill(-1);
    const id = floodFill(mask, w, h, 2, 2, '#FF0000', img, regionOf);
    expect(id).toBe(0);
    expect(img[(2 * w + 2) * 4]).toBe(255);
    expect(img[(2 * w + 15) * 4 + 3]).toBe(0); // other side untouched
    expect(floodFill(mask, w, h, 4, 8, '#0000FF', img, regionOf)).toBe(0);
    expect(img[(2 * w + 2) * 4 + 2]).toBe(255);
    expect(floodFill(mask, w, h, 15, 5, '#00FF00', img, regionOf)).toBe(1);
  });
});

describe('Music and Dance content', () => {
  it('beats use the three drums and never repeat one drum for the whole beat', () => {
    const r = rng(5);
    for (let len = 2; len <= 4; len++) for (let i = 0; i < 60; i++) {
      const p = drumPattern(len, r);
      expect(p).toHaveLength(len);
      for (const d of p) expect([0, 1, 2]).toContain(d);
      expect(new Set(p).size).toBeGreaterThan(1);
    }
  });

  it('Twinkle uses only real xylophone bars', () => {
    for (const n of TWINKLE) expect(n).toBeGreaterThanOrEqual(0), expect(n).toBeLessThan(XYLO_NOTES.length);
  });

  it('dance calls cover every move with no move twice in a row', () => {
    const r = rng(11);
    for (let i = 0; i < 40; i++) {
      const c = danceCalls(r);
      expect(c).toHaveLength(6);
      for (const m of DANCE_MOVES) expect(c).toContain(m);
      for (let j = 1; j < c.length; j++) expect(c[j]).not.toBe(c[j - 1]);
    }
  });
});

describe('world cards', () => {
  it('every world has a spoken description', () => {
    for (const w of WORLDS) expect(LINES.en[`desc_${w.id}` as keyof typeof LINES.en]).toBeDefined();
    expect(LINES.ms.lets_go).toBeDefined();
  });
});
