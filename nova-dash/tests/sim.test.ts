import assert from "node:assert/strict";
import { after, test } from "node:test";
import { CEIL, FLOOR, Sim, toBar } from "../src/sim.ts";
import { LEVELS, LEVEL_IDS, starsFor, type LevelId } from "../src/levels.ts";

const DT = 1 / 60;
const RUNS = 40;

/** Looks ahead by flying both choices in its head, a little like a careful player with a reaction delay. */
function careful(s: Sim, held: boolean) {
  const L = s.level;
  const cost = (hold: number) => {
    let y = s.y, vy = s.vy, bad = 0;
    for (let i = 0; i < 26; i++) {
      const dt = 0.045, t = i * dt;
      vy = Math.max(-L.maxDown, Math.min(L.maxUp, vy + (t < hold ? L.lift : -L.gravity) * dt));
      y += vy * dt;
      if (y < 0.62) (y = 0.62), (vy = 0);
      if (y > 9.38) (y = 9.38), (vy = 0);
      const x = s.x + s.speed * t;
      const w = 1 + (26 - i) * 0.2;
      for (const b of s.bars) if (toBar(x, y, { ...b, ang: b.ang + b.spin * t }) < s.radius + 0.42) bad += 10 * w;
      for (const l of s.lasers) {
        const until = l.phase === "warn" ? L.warn - l.t : 0;
        if (t >= until - 0.1 && Math.abs(l.y - y) < s.radius + 0.6) bad += 12 * w;
      }
      for (const c of s.comets) if (c.t > L.warn * 0.5 && Math.abs(c.y - y) < 1.3) bad += 5;
      bad += Math.abs(y - 5) * 0.02;
    }
    return bad;
  };
  const best = [0, 0.09, 0.18, 0.32, 0.5, 0.8, 1.2].map((h) => [cost(h), h]).sort((a, b) => a[0] - b[0])[0];
  void held;
  return best[1] > 0;
}

function fly(level: LevelId, seed: number, brain: (s: Sim, held: boolean, i: number) => boolean, metres: number) {
  const s = new Sim(level, undefined, seed);
  let held = false;
  for (let i = 0; i < 60 * 600 && !s.over && s.metres < metres; i++) {
    if (i % 4 === 0) held = brain(s, held, i);
    s.step(DT, held);
    for (const e of s.events) if (e.t === "over") ends[`${level} ${e.by}`] = (ends[`${level} ${e.by}`] ?? 0) + 1;
    s.events.length = 0;
    assert.ok(s.y >= FLOOR && s.y <= CEIL && Number.isFinite(s.y), "ship stays in the sky");
  }
  return s;
}
const ends: Record<string, number> = {};
after(() => console.log("  what ended runs:", ends));
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

for (const id of LEVEL_IDS) {
  test(`${id}: three stars can be reached by careful flying`, () => {
    const goal = LEVELS[id].stars[2];
    const runs = Array.from({ length: RUNS }, (_, i) => fly(id, 1000 + i, careful, goal).metres);
    const won = runs.filter((m) => m >= goal).length;
    console.log(`  ${id}: ${won}/${RUNS} careful runs reach ${goal} m, median ${median(runs)} m`);
    assert.ok(won >= RUNS * (id === "legend" ? 0.1 : 0.4), `${won}/${RUNS}`);
  });
}

test("little pilots: a child tapping at random still earns a star", () => {
  const tap = (seed: number) => {
    let a = seed;
    return (_: Sim, held: boolean, i: number) => (i % 24 === 0 ? ((a = (a * 1103515245 + 12345) & 0x7fffffff), a % 100 < 45) : held);
  };
  const at = (id: LevelId) => median(Array.from({ length: RUNS }, (_, i) => fly(id, 50 + i, tap(i + 1), 3000).metres));
  const got = Object.fromEntries(LEVEL_IDS.map((id) => [id, at(id)]));
  console.log("  random tapping, median metres:", got);
  assert.ok(starsFor("tiny", got.tiny) >= 1);
  assert.ok(got.tiny > got.explorer && got.explorer > got.legend, "levels get harder");
});

test("little pilots: not touching the screen at all is still a gentle flight", () => {
  const m = median(Array.from({ length: RUNS }, (_, i) => fly("tiny", 900 + i, () => false, 3000).metres));
  console.log(`  hands off: median ${m} m`);
  assert.ok(m >= 60 && m < LEVELS.tiny.stars[2], "gentle, but three stars need playing");
});

test("a run ends exactly when the hearts run out", () => {
  const s = fly("legend", 3, () => false, 99999);
  assert.ok(s.over && s.hearts === 0);
});
