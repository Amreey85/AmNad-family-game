// Four ways to play. Everything that makes the game easier or harder lives here.

export type LevelId = "tiny" | "explorer" | "captain" | "legend";

export type Level = {
  id: LevelId;
  /** Units per second at the start and at full pace, and how far (metres) it takes to get most of the way there. */
  speed: [number, number, number];
  gravity: number;
  lift: number;
  maxUp: number;
  maxDown: number;
  hearts: number;
  /** Space between obstacles, as a multiple of the ship's own reaction distance. */
  gap: number;
  /** Shortest and longest zap bar. */
  bar: [number, number];
  /** Metres before each hazard first appears. Infinity = never on this level. */
  spinnerFrom: number;
  cometFrom: number;
  laserFrom: number;
  /** Seconds of warning before a comet flies, or a laser fires. */
  warn: number;
  /** Coins drift to the ship from this far away, even without a magnet. */
  pull: number;
  /** Extra room around the ship: smaller = more forgiving. */
  hit: number;
  /** Co-pilot: gently steers away from danger when the player isn't pressing. */
  assist: number;
  /** Chance of a pickup after each stretch. */
  pickups: number;
  /** Metres for 1, 2 and 3 stars. */
  stars: [number, number, number];
};

export const LEVELS: Record<LevelId, Level> = {
  tiny: {
    id: "tiny", speed: [5.6, 7.4, 900], gravity: 13, lift: 17, maxUp: 5.2, maxDown: 4.8, hearts: 5, gap: 2.1, bar: [1.6, 2.6],
    spinnerFrom: Infinity, cometFrom: Infinity, laserFrom: Infinity, warn: 3, pull: 2.6, hit: 0.3, assist: 1, pickups: 0.42, stars: [150, 400, 800],
  },
  explorer: {
    id: "explorer", speed: [7, 11, 1500], gravity: 24, lift: 30, maxUp: 8, maxDown: 8.4, hearts: 3, gap: 1.5, bar: [2, 3.4],
    spinnerFrom: 700, cometFrom: 250, laserFrom: Infinity, warn: 2.2, pull: 1.4, hit: 0.36, assist: 0, pickups: 0.3, stars: [200, 500, 1000],
  },
  captain: {
    id: "captain", speed: [8.6, 16, 2200], gravity: 36, lift: 45, maxUp: 12, maxDown: 13.5, hearts: 2, gap: 1.18, bar: [2.4, 4],
    spinnerFrom: 450, cometFrom: 180, laserFrom: 500, warn: 1.7, pull: 0, hit: 0.42, assist: 0, pickups: 0.2, stars: [250, 750, 1500],
  },
  legend: {
    id: "legend", speed: [9.6, 19, 2600], gravity: 44, lift: 54, maxUp: 14.3, maxDown: 17, hearts: 1, gap: 1.3, bar: [2.6, 4.2],
    spinnerFrom: 300, cometFrom: 120, laserFrom: 350, warn: 1.3, pull: 0, hit: 0.46, assist: 0, pickups: 0.15, stars: [300, 700, 1300],
  },
};
export const LEVEL_IDS = Object.keys(LEVELS) as LevelId[];
export const starsFor = (id: LevelId, metres: number) => LEVELS[id].stars.filter((m) => metres >= m).length;

export type UpgradeId = "magnet" | "double" | "turbo";
/** Seconds at each upgrade step, and the price of the next step. */
export const UPGRADES: Record<UpgradeId, { secs: number[]; cost: number[] }> = {
  magnet: { secs: [6, 8, 10, 12, 15], cost: [60, 150, 300, 600] },
  double: { secs: [8, 10, 12, 15, 18], cost: [60, 150, 300, 600] },
  turbo: { secs: [3, 3.8, 4.6, 5.4, 6.5], cost: [100, 220, 420, 800] },
};
