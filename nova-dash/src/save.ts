import type { PilotId, TrailId } from "./models.ts";
import type { LevelId, UpgradeId } from "./levels.ts";
import type { Stats } from "./sim.ts";

// Progress stays on the device. Each family member gets their own slot, so a shared tablet works.

export type MissionId = "coins" | "dist" | "near" | "boxes" | "smashed" | "pickups" | "air" | "runs";
export type Mission = { id: MissionId; goal: number; have: number; prize: number };
export type Save = {
  coins: number;
  pilots: PilotId[];
  pilot: PilotId;
  trails: TrailId[];
  trail: TrailId;
  up: Record<UpgradeId, number>;
  best: Partial<Record<LevelId, number>>;
  level: LevelId;
  missions: Mission[];
  done: number;
  flights: number;
  muted: boolean;
  lang: "en" | "ms" | null;
};
const fresh = (): Save => ({ coins: 0, pilots: ["bunny", "bear"], pilot: "bunny", trails: ["tangerine"], trail: "tangerine", up: { magnet: 0, double: 0, turbo: 0 }, best: {}, level: "tiny", missions: [], done: 0, flights: 0, muted: false, lang: null });

/** One flight, or added up over many. */
const SINGLE: MissionId[] = ["coins", "dist", "near", "air"];
const GOALS: Record<MissionId, number[]> = {
  coins: [25, 50, 90, 140, 200], dist: [150, 300, 500, 800, 1200], near: [2, 3, 5, 7, 10], air: [60, 120, 200, 320, 500],
  boxes: [2, 3, 4, 5, 7], smashed: [2, 4, 7, 10, 15], pickups: [2, 5, 8, 12, 18], runs: [2, 3, 4, 5, 6],
};

let slot = "me";
export let save = fresh();
const key = () => `nova-dash:1:${slot}`;

export function load(who = "me") {
  slot = who;
  try {
    const raw = JSON.parse(localStorage.getItem(key()) ?? "null");
    save = raw && typeof raw === "object" ? { ...fresh(), ...raw, up: { ...fresh().up, ...raw.up } } : fresh();
  } catch {
    save = fresh();
  }
  refill();
}
export function store() {
  try {
    localStorage.setItem(key(), JSON.stringify(save));
  } catch {
    /* private mode: play on without saving */
  }
}
function refill() {
  const all = Object.keys(GOALS) as MissionId[];
  while (save.missions.length < 3) {
    const free = all.filter((id) => !save.missions.some((m) => m.id === id));
    const id = free[Math.floor(Math.random() * free.length)];
    const tier = Math.min(4, Math.floor(save.done / 3));
    save.missions.push({ id, goal: GOALS[id][tier], have: 0, prize: 20 + tier * 15 });
  }
}
const value = (id: MissionId, s: Stats) => (id === "runs" ? 0 : s[id]);

/** Missions finished so far in this flight. */
export function reached(s: Stats) {
  return save.missions.filter((m) => m.have < m.goal && (SINGLE.includes(m.id) ? value(m.id, s) : m.have + value(m.id, s)) >= m.goal);
}
/** Bank a flight: missions, coins and best distance. */
export function bank(level: LevelId, s: Stats) {
  save.flights++;
  const won: Mission[] = [];
  for (const m of save.missions) {
    if (m.id === "runs") m.have++;
    else if (SINGLE.includes(m.id)) m.have = value(m.id, s) >= m.goal ? m.goal : 0;
    else m.have += value(m.id, s);
    if (m.have >= m.goal) won.push(m);
  }
  save.missions = save.missions.filter((m) => !won.includes(m));
  save.done += won.length;
  save.coins += s.coins + won.reduce((a, m) => a + m.prize, 0);
  const before = save.best[level] ?? 0;
  save.best[level] = Math.max(before, s.dist);
  refill();
  store();
  return { won, before };
}
