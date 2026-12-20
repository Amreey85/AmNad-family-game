import { PENDING_RECORDING } from '../../src/explorers/audio/townLines';
import { describe, expect, it } from 'vitest';
import { ALPHABET, buildRound, difficultyFor, LETTERS, rng, starsForRound, voiceKeys } from '../../src/explorers/abc/letters';
import { PICTURE_WORDS } from '../../src/explorers/abc/pictures';
import { LINES } from '../../src/explorers/audio/lines';
import { awardBadges, defaultProgress, sanitizeProgress } from '../../src/explorers/store/progress';
import { WORLDS } from '../../src/explorers/worlds/registry';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

describe('alphabet content', () => {
  it('has 26 letters, each with a word that starts with it and a picture', () => {
    expect(LETTERS).toHaveLength(26);
    for (const l of LETTERS) {
      expect(l.word[0].toUpperCase()).toBe(l.upper === 'X' ? 'X' : l.upper);
      expect(l.lower).toBe(l.upper.toLowerCase());
      expect(PICTURE_WORDS).toContain(l.word);
    }
  });

  it('uses culturally appropriate words (P is panda)', () => {
    expect(LETTERS.find((l) => l.upper === 'P')!.word).toBe('panda');
  });

  it('has narration text for every key in English and Malay', () => {
    for (const l of ALPHABET) {
      for (const k of [voiceKeys.name(l), voiceKeys.phonic(l), voiceKeys.word(l)]) {
        expect(LINES.en[k], k).toBeTruthy();
        expect(LINES.ms[k], k).toBeTruthy();
      }
    }
    for (const k of Object.keys(LINES.en)) expect(LINES.ms[k], k).toBeTruthy();
  });

  it('bundles a recorded English clip for every narration line', () => {
    const files = new Set(readdirSync(join(__dirname, '../../public/voice/en')).map((f) => f.replace('.mp3', '')));
    for (const k of Object.keys(LINES.en)) if (!PENDING_RECORDING.en.includes(k)) expect(files.has(k), k).toBe(true);
  });
});

describe('adaptive rounds', () => {
  it('starts easy and grows with practice', () => {
    expect(difficultyFor(0)).toEqual({ choices: 2, lower: 'never' });
    expect(difficultyFor(1).choices).toBe(3);
    expect(difficultyFor(3).lower).toBe('always');
    expect(difficultyFor(10)).toEqual({ choices: 4, lower: 'mixed' });
  });

  it('builds rounds whose choices contain the target exactly once', () => {
    for (let seed = 1; seed < 40; seed++) {
      const round = buildRound(seed % 7, {}, 5, rng(seed));
      expect(round).toHaveLength(5);
      for (const q of round) {
        expect(q.choices.filter((c) => c === q.target)).toHaveLength(1);
        expect(new Set(q.choices).size).toBe(q.choices.length);
      }
    }
  });

  it('targets the least-practised letters first', () => {
    const mastery = Object.fromEntries(ALPHABET.map((l) => [l, 5]));
    mastery.K = 0;
    mastery.R = 1;
    const targets = buildRound(2, mastery, 2, rng(3)).map((q) => q.target).sort();
    expect(targets).toEqual(['K', 'R']);
  });

  it('avoids look-alike pairs at the easiest level', () => {
    for (let seed = 1; seed < 200; seed++) {
      const [q] = buildRound(0, { B: 0 }, 1, rng(seed));
      if (q.target === 'B') expect(q.choices).not.toContain('D');
    }
  });

  it('never gives fewer than one star', () => {
    expect(starsForRound(0, 5)).toBe(1);
    expect(starsForRound(3, 5)).toBe(2);
    expect(starsForRound(5, 5)).toBe(3);
  });
});

describe('progress model', () => {
  it('sanitises corrupt or hostile saved data', () => {
    const p = sanitizeProgress({ buddy: 'evil', lettersFound: ['A', 'A', '<script>', 'B'], stars: -5, mastery: { A: 3, __proto__: 1, ZZ: 9 }, settings: { music: 7, language: 'fr', playtimeMinutes: 13 } });
    expect(p.buddy).toBe('biscuit');
    expect(p.lettersFound).toEqual(['A', 'B']);
    expect(p.stars).toBe(0);
    expect(p.mastery).toEqual({ A: 3 });
    expect(p.settings.music).toBe(1);
    expect(p.settings.language).toBe('en');
    expect(p.settings.playtimeMinutes).toBe(20);
    expect(sanitizeProgress(null)).toEqual(defaultProgress());
  });

  it('awards badges once, for exploring rather than speed', () => {
    const p = defaultProgress();
    p.lettersFound = ['A'];
    expect(awardBadges(p)).toEqual(['first-letter']);
    expect(awardBadges(p)).toEqual([]);
    p.games.picnic.rounds = 1;
    expect(awardBadges(p)).toEqual(['picnic-helper']);
  });
});

describe('world registry', () => {
  it('lists the eight planned worlds with ABC, Numbers, Safari, Rescue and Little Town playable', () => {
    expect(WORLDS.map((w) => w.id)).toEqual(['abc', 'numbers', 'safari', 'rescue', 'ocean', 'town', 'art', 'music']);
    expect(WORLDS.filter((w) => w.status === 'play').map((w) => w.id)).toEqual(['abc', 'numbers', 'safari', 'rescue', 'town']);
  });
});
