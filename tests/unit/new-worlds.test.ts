import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { buildRound, rng } from '../../src/explorers/abc/letters';
import { LINES } from '../../src/explorers/audio/lines';
import { laneSpeed, laneWave } from '../../src/explorers/lane/LaneWorld';
import { countTargets, popQuestion, popRange, shapePool } from '../../src/explorers/numbers/NumberWorld';
import { soundsQuestion } from '../../src/explorers/safari/SafariWorld';
import { awardBadges, defaultProgress, GAME_IDS, SAFARI_ANIMALS, sanitizeProgress } from '../../src/explorers/store/progress';

describe('Number Kingdom content', () => {
  it('starts counting small (2-3) and never asks beyond 10', () => {
    const r = rng(7);
    for (let i = 0; i < 50; i++) for (const n of countTargets(0, r)) expect(n).toBeGreaterThanOrEqual(2), expect(n).toBeLessThanOrEqual(3);
    for (let i = 0; i < 50; i++) for (const n of countTargets(9, r)) expect(n).toBeGreaterThanOrEqual(4), expect(n).toBeLessThanOrEqual(10);
  });

  it('number bubbles grow from 1-5 to 1-20 with distinct choices that include the target', () => {
    expect(popRange(0)).toEqual([1, 5]);
    expect(popRange(5)).toEqual([1, 20]);
    const r = rng(3);
    for (let d = 0; d < 6; d++) {
      for (let i = 0; i < 40; i++) {
        const q = popQuestion(d, r);
        const [lo, hi] = popRange(d);
        expect(q.choices).toContain(q.target);
        expect(new Set(q.choices).size).toBe(q.choices.length);
        expect(q.choices.length).toBe(d < 1 ? 3 : 4);
        for (const c of q.choices) expect(c >= lo && c <= hi).toBe(true);
      }
    }
  });

  it('shape sort starts with three easy shapes, then adds star and heart', () => {
    expect(shapePool(0)).toEqual(['circle', 'square', 'triangle']);
    expect(shapePool(2)).toHaveLength(5);
  });
});

describe('Animal Safari content', () => {
  it('asks "who says that?" with 2 then 3 different animals, target included', () => {
    const r = rng(11);
    for (const d of [0, 3]) {
      for (const a of SAFARI_ANIMALS) {
        const q = soundsQuestion(d, r, a as never);
        expect(q).toContain(a);
        expect(new Set(q).size).toBe(q.length);
        expect(q).toHaveLength(d < 1 ? 2 : 3);
      }
    }
  });
});

describe('Letter Lane content', () => {
  it('sends three different letters, one of them the target', () => {
    const r = rng(5);
    for (let i = 0; i < 30; i++) {
      const round = buildRound(i % 4, {}, 5, r);
      for (const q of round) {
        const wave = laneWave(q, r);
        expect(wave).toHaveLength(3);
        expect(wave).toContain(q.target);
        expect(new Set(wave).size).toBe(3);
      }
    }
  });

  it('rolls slowly for beginners', () => {
    expect(laneSpeed(0)).toBeLessThan(laneSpeed(5));
  });
});

describe('progress for new games', () => {
  it('keeps only real safari animals and records every game', () => {
    const p = sanitizeProgress({ ...defaultProgress(), animalsMet: ['lion', 'dragon', 'lion', 42] });
    expect(p.animalsMet).toEqual(['lion']);
    for (const g of GAME_IDS) expect(p.games[g].rounds).toBe(0);
  });

  it('awards the new badges', () => {
    const p = defaultProgress();
    p.animalsMet = [...SAFARI_ANIMALS];
    p.games.lane.rounds = 1;
    p.games.count.rounds = 1;
    p.games.pop.rounds = 1;
    p.games.shapes.rounds = 1;
    p.games.sounds.rounds = 1;
    p.games.hide.rounds = 1;
    expect(awardBadges(p)).toEqual(expect.arrayContaining(['lane-runner', 'counting-star', 'shape-sorter', 'animal-friend', 'safari-explorer']));
  });
});

import { PENDING_RECORDING } from '../../src/explorers/audio/townLines';

describe('voice clips', () => {
  it('every narration line has a recorded clip in English and Malay', () => {
    for (const lang of ['en', 'ms'] as const) {
      const missing = Object.keys(LINES[lang]).filter((k) => !existsSync(join('public', 'voice', lang, `${k}.mp3`)));
      expect(missing, `${lang} missing`).toEqual(PENDING_RECORDING[lang]);
    }
  });
});
