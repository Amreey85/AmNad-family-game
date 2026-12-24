import assert from "node:assert/strict";
import { test } from "node:test";
import { CEIL, Sim, toBar } from "../src/sim.ts";
import { LEVELS, type LevelId } from "../src/levels.ts";

/** Every height and climb rate a player could be at, carried forward past every bar: it must never run dry. */
function routeExists(level: LevelId, seed: number, metres: number) {
  const s = new Sim(level, undefined, seed);
  const L = s.level;
  s.safe = Infinity;
  const dt = 1 / 30;
  let states = new Map<number, [number, number]>([[0, [s.y, 0]]]);
  while (s.metres < metres) {
    s.step(dt, false);
    s.events.length = 0;
    s.turbo = 0;
    s.ride = null;
    const next = new Map<number, [number, number]>();
    const near = s.bars.filter((b) => Math.abs(b.x - s.x) < 5);
    for (const [y0, v0] of states.values()) {
      for (const a of [L.lift, -L.gravity]) {
        let v = Math.max(-L.maxDown, Math.min(L.maxUp, v0 + a * dt));
        let y = y0 + v * dt;
        if (y < 0.62) (y = 0.62), (v = 0);
        if (y > CEIL - 0.62) (y = CEIL - 0.62), (v = 0);
        if (near.some((b) => toBar(s.x, y, b) < s.radius + 0.26)) continue;
        next.set(Math.round(y * 8) * 1000 + Math.round((v / L.maxDown) * 12), [y, v]);
      }
    }
    states = next;
    if (!states.size) return s.metres;
  }
  return metres;
}

export function fair(id: LevelId) {
  test(`${id}: there is always a way through the bars`, () => {
    const goal = LEVELS[id].stars[2];
    const stuck = Array.from({ length: 25 }, (_, i) => routeExists(id, 7000 + i, goal)).filter((m) => m < goal);
    console.log(`  ${id}: blocked layouts ${stuck.length}/25`);
    assert.deepEqual(stuck, []);
  });
}
