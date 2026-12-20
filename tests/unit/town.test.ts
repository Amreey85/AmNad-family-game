import { describe, expect, it } from 'vitest';
import { awardBadges, defaultProgress } from '../../src/explorers/store/progress';
import { AILMENT_TOOL, BAKE_STEPS, BED_STEPS, berryTarget, bugCount, vetPatients } from '../../src/explorers/town/TownWorld';
import { rand } from '../../src/explorers/worlds/BaseWorld';
import { LINES } from '../../src/explorers/audio/lines';

describe('Little Town', () => {
  it('gives three different patients, one per ailment, each with a matching tool', () => {
    for (let seed = 1; seed < 40; seed++) {
      const p = vetPatients(rand(seed));
      expect(p).toHaveLength(3);
      expect(new Set(p.map((x) => x.ailment)).size).toBe(3);
      expect(new Set(p.map((x) => x.kind)).size).toBe(3);
      for (const x of p) expect(AILMENT_TOOL[x.ailment]).toBeTruthy();
    }
  });

  it('starts easier the first time (fewer bugs and strawberries)', () => {
    expect(bugCount(0)).toBeLessThan(bugCount(1));
    expect(berryTarget(0)).toBe(3);
    expect(berryTarget(2)).toBe(5);
  });

  it('has a spoken line for every step in both languages', () => {
    for (const lang of ['en', 'ms'] as const) {
      for (const s of BAKE_STEPS) expect(LINES[lang][`bake_${s}`], s).toBeTruthy();
      for (const s of BED_STEPS) expect(LINES[lang][`bed_${s}`], s).toBeTruthy();
      for (const a of Object.keys(AILMENT_TOOL)) expect(LINES[lang][`vet_${a}`], a).toBeTruthy();
    }
  });

  it('awards town badges for helping', () => {
    const p = defaultProgress();
    p.games.vet.rounds = 1;
    expect(awardBadges(p)).toEqual(['little-doctor']);
    p.games.bake.rounds = 1;
    p.games.teeth.rounds = 1;
    p.games.bed.rounds = 1;
    expect(awardBadges(p)).toEqual(['little-baker', 'town-helper']);
  });
});
