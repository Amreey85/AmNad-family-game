/**
 * Explorer progress model and sanitiser. Pure TypeScript so it can be unit tested.
 */
import type { HeroId, Language, QualityMode } from '../../core/types';
import { ALPHABET } from '../abc/letters';

export type GameId = 'garden' | 'hunt' | 'picnic' | 'lane' | 'trace' | 'count' | 'shapes' | 'pop' | 'hello' | 'sounds' | 'hide' | 'vet' | 'teeth' | 'bake' | 'bed' | 'sea' | 'fish' | 'clean' | 'colour' | 'mix' | 'build' | 'drums' | 'xylo' | 'dance';
export const GAME_IDS: GameId[] = ['garden', 'hunt', 'picnic', 'lane', 'trace', 'count', 'shapes', 'pop', 'hello', 'sounds', 'hide', 'vet', 'teeth', 'bake', 'bed', 'sea', 'fish', 'clean', 'colour', 'mix', 'build', 'drums', 'xylo', 'dance'];
/** Animals a child can meet in Animal Safari (each is a collectible friend). */
export const SAFARI_ANIMALS = ['lion', 'elephant', 'giraffe', 'zebra', 'monkey', 'hippo', 'parrot', 'frog'];

export interface GameRecord {
  rounds: number;
  stars: number;
}

export interface ExplorerSettings {
  language: Language;
  music: number;
  sfx: number;
  voice: number;
  /** Minutes before a gentle break reminder; 0 = off. */
  playtimeMinutes: number;
  quality: QualityMode;
  /** World ids a parent has switched off. */
  hiddenWorlds: string[];
}

export interface ExplorerProgress {
  version: 1;
  buddy: HeroId;
  /** Letters discovered in the Letter Garden; each is a sticker. */
  lettersFound: string[];
  /** Correct answers per letter across games (spaced practice). */
  mastery: Record<string, number>;
  games: Record<GameId, GameRecord>;
  /** Safari animals the child has met (collectible friends). */
  animalsMet: string[];
  /** Letters traced in both upper and lower case (Letter Tracing). */
  traced: string[];
  stars: number;
  badges: string[];
  worldVisits: Record<string, number>;
  playSeconds: number;
  settings: ExplorerSettings;
}

export const PLAYTIME_OPTIONS = [0, 10, 15, 20, 30, 45];

export function defaultProgress(): ExplorerProgress {
  return {
    version: 1,
    buddy: 'biscuit',
    lettersFound: [],
    mastery: {},
    games: Object.fromEntries(GAME_IDS.map((g) => [g, { rounds: 0, stars: 0 }])) as Record<GameId, GameRecord>,
    animalsMet: [],
    traced: [],
    stars: 0,
    badges: [],
    worldVisits: {},
    playSeconds: 0,
    settings: { language: 'en', music: 0.5, sfx: 0.8, voice: 1, playtimeMinutes: 20, quality: 'auto', hiddenWorlds: [] },
  };
}

const num = (v: unknown, d: number, min = 0, max = Number.MAX_SAFE_INTEGER): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d;

export function sanitizeProgress(raw: unknown): ExplorerProgress {
  const d = defaultProgress();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<ExplorerProgress> & Record<string, unknown>;
  const s = (r.settings ?? {}) as Partial<ExplorerSettings>;
  const games = { ...d.games };
  for (const g of GAME_IDS) {
    const gr = (r.games as Record<string, GameRecord> | undefined)?.[g];
    if (gr) games[g] = { rounds: num(gr.rounds, 0), stars: num(gr.stars, 0) };
  }
  const mastery: Record<string, number> = {};
  if (r.mastery && typeof r.mastery === 'object') {
    for (const [k, v] of Object.entries(r.mastery)) if (ALPHABET.includes(k)) mastery[k] = num(v, 0);
  }
  return {
    version: 1,
    buddy: r.buddy === 'pepper' || r.buddy === 'poppy' || r.buddy === 'biscuit' ? r.buddy : d.buddy,
    lettersFound: Array.isArray(r.lettersFound) ? [...new Set(r.lettersFound.filter((l) => ALPHABET.includes(l)))] : [],
    mastery,
    games,
    animalsMet: Array.isArray(r.animalsMet) ? [...new Set(r.animalsMet.filter((a) => SAFARI_ANIMALS.includes(a)))] : [],
    traced: Array.isArray(r.traced) ? [...new Set(r.traced.filter((l) => ALPHABET.includes(l)))] : [],
    stars: num(r.stars, 0),
    badges: Array.isArray(r.badges) ? r.badges.filter((b): b is string => typeof b === 'string').slice(0, 100) : [],
    worldVisits:
      r.worldVisits && typeof r.worldVisits === 'object'
        ? Object.fromEntries(Object.entries(r.worldVisits).map(([k, v]) => [k, num(v, 0)]))
        : {},
    playSeconds: num(r.playSeconds, 0),
    settings: {
      language: s.language === 'ms' ? 'ms' : 'en',
      music: num(s.music, d.settings.music, 0, 1),
      sfx: num(s.sfx, d.settings.sfx, 0, 1),
      voice: num(s.voice, d.settings.voice, 0, 1),
      playtimeMinutes: PLAYTIME_OPTIONS.includes(s.playtimeMinutes as number) ? (s.playtimeMinutes as number) : d.settings.playtimeMinutes,
      quality: s.quality === 'high' || s.quality === 'low' ? s.quality : 'auto',
      hiddenWorlds: Array.isArray(s.hiddenWorlds) ? s.hiddenWorlds.filter((w): w is string => typeof w === 'string') : [],
    },
  };
}

export interface BadgeDef {
  id: string;
  test: (p: ExplorerProgress) => boolean;
}

/** Badges are earned by exploring and practising, never by speed or score. */
export const BADGES: BadgeDef[] = [
  { id: 'first-letter', test: (p) => p.lettersFound.length >= 1 },
  { id: 'ten-letters', test: (p) => p.lettersFound.length >= 10 },
  { id: 'all-letters', test: (p) => p.lettersFound.length >= 26 },
  { id: 'balloon-popper', test: (p) => p.games.hunt.rounds >= 1 },
  { id: 'picnic-helper', test: (p) => p.games.picnic.rounds >= 1 },
  { id: 'letter-star', test: (p) => p.games.hunt.rounds + p.games.picnic.rounds >= 5 },
  { id: 'lane-runner', test: (p) => p.games.lane.rounds >= 1 },
  { id: 'little-writer', test: (p) => p.traced.length >= 3 },
  { id: 'counting-star', test: (p) => p.games.count.rounds + p.games.pop.rounds >= 2 },
  { id: 'shape-sorter', test: (p) => p.games.shapes.rounds >= 1 },
  { id: 'animal-friend', test: (p) => p.animalsMet.length >= 8 },
  { id: 'safari-explorer', test: (p) => p.games.sounds.rounds + p.games.hide.rounds >= 2 },
  { id: 'little-doctor', test: (p) => p.games.vet.rounds >= 1 },
  { id: 'little-baker', test: (p) => p.games.bake.rounds >= 1 },
  { id: 'town-helper', test: (p) => (['vet', 'teeth', 'bake', 'bed'] as const).every((g) => p.games[g].rounds >= 1) },
  { id: 'sea-friend', test: (p) => p.games.sea.rounds >= 1 },
  { id: 'ocean-helper', test: (p) => p.games.clean.rounds >= 1 },
  { id: 'little-artist', test: (p) => p.games.colour.rounds + p.games.mix.rounds + p.games.build.rounds >= 2 },
  { id: 'music-star', test: (p) => p.games.drums.rounds + p.games.xylo.rounds + p.games.dance.rounds >= 2 },
];

/** Returns ids of badges newly earned (and records them). */
export function awardBadges(p: ExplorerProgress): string[] {
  const fresh = BADGES.filter((b) => !p.badges.includes(b.id) && b.test(p)).map((b) => b.id);
  p.badges.push(...fresh);
  return fresh;
}
