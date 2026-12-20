/**
 * ABC Adventure curriculum data. Pure data and helpers, no Babylon imports,
 * so the learning logic can be unit tested.
 */
export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
export type Letter = (typeof ALPHABET)[number];

export interface LetterInfo {
  upper: string;
  lower: string;
  /** Picture word that starts with the letter's most common sound. */
  word: string;
  /** Block colour in the garden (cycled rainbow so neighbours differ). */
  colour: string;
}

const WORDS: Record<string, string> = {
  A: 'apple', B: 'ball', C: 'cat', D: 'duck', E: 'egg', F: 'fish', G: 'grapes', H: 'hat', I: 'igloo',
  J: 'juice', K: 'kite', L: 'leaf', M: 'moon', N: 'nest', O: 'octopus', P: 'panda', Q: 'queen', R: 'rainbow',
  S: 'sun', T: 'tree', U: 'umbrella', V: 'van', W: 'watermelon', X: 'xylophone', Y: 'yo-yo', Z: 'zebra',
};

export const BLOCK_COLOURS = ['#FF5D73', '#FF9F1C', '#FFD23F', '#2EC27E', '#3A86FF', '#9B5DE5'];

export const LETTERS: LetterInfo[] = ALPHABET.map((u, i) => ({
  upper: u,
  lower: u.toLowerCase(),
  word: WORDS[u],
  colour: BLOCK_COLOURS[i % BLOCK_COLOURS.length],
}));

export function letterInfo(l: string): LetterInfo {
  const i = ALPHABET.indexOf(l.toUpperCase());
  if (i < 0) throw new Error(`Unknown letter ${l}`);
  return LETTERS[i];
}

/** Voice clip keys used by the narration bank. */
export const voiceKeys = {
  name: (l: string) => `letter_${l.toUpperCase()}`,
  phonic: (l: string) => `phonic_${l.toUpperCase()}`,
  word: (l: string) => `word_${l.toUpperCase()}`,
};

/** Simple seeded PRNG so rounds are reproducible in tests. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

export function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface ChoiceRound {
  target: string;
  choices: string[];
  /** Show lowercase glyphs instead of uppercase. */
  lower: boolean;
}

/**
 * Difficulty ladder for the balloon hunt and the picnic.
 * Level 0: 2 choices, uppercase. Level 1: 3 choices. Level 2: 3 choices, lowercase.
 * Level 3: 4 choices mixed case. Levels rise with finished rounds, never fall,
 * and each round prefers letters the child has met least.
 */
export function difficultyFor(roundsDone: number): { choices: number; lower: 'never' | 'always' | 'mixed' } {
  if (roundsDone < 1) return { choices: 2, lower: 'never' };
  if (roundsDone < 3) return { choices: 3, lower: 'never' };
  if (roundsDone < 5) return { choices: 3, lower: 'always' };
  return { choices: 4, lower: 'mixed' };
}

/**
 * Build `count` questions. Targets are drawn from the letters with the fewest
 * correct answers so far (spaced practice); distractors avoid look-alike pairs
 * at the easiest level so early rounds stay winnable.
 */
export function buildRound(
  roundsDone: number,
  mastery: Record<string, number>,
  count: number,
  rand: () => number,
): ChoiceRound[] {
  const d = difficultyFor(roundsDone);
  const ranked = shuffle(ALPHABET, rand).sort((a, b) => (mastery[a] ?? 0) - (mastery[b] ?? 0));
  const targets = ranked.slice(0, count);
  const lookAlike: Record<string, string> = { b: 'd', d: 'b', p: 'q', q: 'p', m: 'w', w: 'm', n: 'u', u: 'n' };
  return targets.map((target) => {
    const pool = shuffle(ALPHABET.filter((l) => l !== target), rand).filter(
      (l) => d.choices > 2 || lookAlike[target.toLowerCase()] !== l.toLowerCase(),
    );
    const choices = shuffle([target, ...pool.slice(0, d.choices - 1)], rand);
    const lower = d.lower === 'always' ? true : d.lower === 'mixed' ? rand() < 0.5 : false;
    return { target, choices, lower };
  });
}

/** Stars for a finished round: always at least one, never punitive. */
export function starsForRound(firstTryCorrect: number, questions: number): 1 | 2 | 3 {
  const r = questions ? firstTryCorrect / questions : 1;
  if (r >= 0.8) return 3;
  if (r >= 0.5) return 2;
  return 1;
}
