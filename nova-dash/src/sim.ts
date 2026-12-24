import { LEVELS, type Level, type LevelId } from "./levels.ts";

// The rules of the game with no graphics in them, so bots can play thousands of metres in a test.
// x runs forwards, y runs up. The ship flies between FLOOR and CEIL.

export const FLOOR = 0;
export const CEIL = 10;
export const METRES = 1.5; // metres per unit
export const WORLD_METRES = 400;
export const WORLDS = 4;
const SHIP = 0.62; // resting height above the floor
export const VIEW = 46; // how far ahead things are placed

export type PickupKind = "shield" | "magnet" | "double" | "turbo" | "heart" | "box";
export type Coin = { x: number; y: number; pulled: boolean };
export type Bar = { x: number; y: number; len: number; ang: number; spin: number; near: number; passed: boolean; dead: boolean; id: number };
export type Pickup = { x: number; y: number; kind: PickupKind; id: number };
export type Comet = { y: number; dx: number; t: number; phase: "warn" | "fly"; track: boolean; id: number };
export type Laser = { y: number; t: number; phase: "warn" | "fire"; id: number };
type Trigger = { x: number; what: "comet" | "laser"; n: number };
export type Ride = "buggy" | "glider";

export type SimEvent =
  | { t: "coin"; x: number; y: number; streak: number }
  | { t: "pickup"; kind: PickupKind; x: number; y: number }
  | { t: "ride"; ride: Ride }
  | { t: "smash" | "near"; x: number; y: number }
  | { t: "hurt"; left: number; saved: "shield" | "ride" | null }
  | { t: "comet-warn" | "comet-fly" | "laser-warn" | "laser-fire" | "jump" | "land" | "turbo-end" }
  | { t: "world"; world: number }
  | { t: "over"; by: "bar" | "spinner" | "comet" | "laser" };

export type Stats = { coins: number; dist: number; comets: number; near: number; lasers: number; boxes: number; smashed: number; pickups: number; air: number };
export type Power = { magnet: number; double: number; turbo: number };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ease = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Shortest distance from a point to a bar's centre line. */
export function toBar(px: number, py: number, b: { x: number; y: number; len: number; ang: number }) {
  const cx = Math.cos(b.ang);
  const cy = Math.sin(b.ang);
  const k = clamp((px - b.x) * cx + (py - b.y) * cy, -b.len / 2, b.len / 2);
  return Math.hypot(px - b.x - cx * k, py - b.y - cy * k);
}

export class Sim {
  readonly level: Level;
  x = 0;
  y = SHIP;
  vy = 0;
  speed: number;
  time = 0;
  hearts: number;
  shield = false;
  magnet = 0;
  double = 0;
  turbo = 0;
  safe = 1.5; // seconds of blinking safety
  ride: Ride | null = null;
  grounded = true;
  over = false;
  coins: Coin[] = [];
  bars: Bar[] = [];
  pickups: Pickup[] = [];
  comets: Comet[] = [];
  lasers: Laser[] = [];
  events: SimEvent[] = [];
  stats: Stats = { coins: 0, dist: 0, comets: 0, near: 0, lasers: 0, boxes: 0, smashed: 0, pickups: 0, air: 0 };
  private triggers: Trigger[] = [];
  private next = 22;
  private chunk = 0;
  private world = 0;
  private streak = 0;
  private streakT = 0;
  private airFrom = 0;
  private jumps = 0;
  private wasHeld = false;
  private lastPress = 0;
  private id = 1;
  private r: () => number;
  private power: Power;

  constructor(level: LevelId, power: Power = { magnet: 6, double: 8, turbo: 3 }, seed = Math.floor(Math.random() * 2 ** 32)) {
    this.level = LEVELS[level];
    this.power = power;
    this.r = rng(seed);
    this.hearts = this.level.hearts;
    this.speed = this.level.speed[0];
    this.fill();
  }

  get metres() {
    return Math.floor(this.x * METRES);
  }
  get radius() {
    return this.level.hit + (this.ride ? 0.08 : 0);
  }

  // --- Building the way ahead -------------------------------------------------------------------

  private rand = (a: number, b: number) => a + (b - a) * this.r();
  private pick = <T,>(xs: readonly T[]) => xs[Math.floor(this.r() * xs.length)];

  /** Forward space needed to cross the sky at a given distance, with this level's breathing room. */
  private room(atX: number) {
    const [from, to, over] = this.level.speed;
    const v = from + (to - from) * (1 - Math.exp((-atX * METRES) / over));
    const cross = 5.5 / Math.min(this.level.maxUp, this.level.maxDown) + 0.35;
    return Math.max(5.5, v * cross * this.level.gap);
  }

  private addBar(x: number, spinner: boolean, diff: number) {
    const [lo, hi] = this.level.bar;
    let len = this.rand(lo, lo + (hi - lo) * (0.4 + diff * 0.6));
    let ang = this.pick([Math.PI / 2, Math.PI / 2, 0, Math.PI / 4, -Math.PI / 4]);
    let spin = 0;
    if (spinner) {
      len = Math.min(len, 3.2);
      ang = this.r() * Math.PI;
      spin = (this.r() < 0.5 ? -1 : 1) * this.rand(0.9, 1.4 + diff * 0.8);
    }
    const ext = spin ? len / 2 : (Math.abs(Math.sin(ang)) * len) / 2;
    // Always leaves a comfortable way past, above or below.
    // Some hug the ground, so staying down is never a safe plan.
    const y = this.r() < 0.28 ? FLOOR + ext + 0.35 : this.rand(FLOOR + ext + 0.5, CEIL - ext - 0.5);
    const b: Bar = { x, y, len, ang, spin, near: 99, passed: false, dead: false, id: this.id++ };
    this.bars.push(b);
    return b;
  }

  private coinShape(kind: string, n: number): [number, number][] {
    const p: [number, number][] = [];
    const s = 0.85;
    if (kind === "line") for (let i = 0; i < n; i++) p.push([i * s, 0]);
    if (kind === "wave") for (let i = 0; i < n; i++) p.push([i * s, Math.sin(i / 2.6) * 1.2]);
    if (kind === "arc") for (let i = 0; i < n; i++) p.push([i * s, Math.sin((i / (n - 1)) * Math.PI) * 2.3]);
    if (kind === "block") for (let i = 0; i < n; i++) p.push([Math.floor(i / 3) * s, (i % 3) * s]);
    if (kind === "star") {
      for (let i = 0; i < 20; i++) {
        const a = (Math.floor(i / 2) / 10) * Math.PI * 2 + Math.PI / 2;
        const b = ((Math.floor(i / 2) + 1) / 10) * Math.PI * 2 + Math.PI / 2;
        const ra = Math.floor(i / 2) % 2 ? 1.05 : 2.3;
        const rb = Math.floor(i / 2) % 2 ? 2.3 : 1.05;
        const k = (i % 2) * 0.5;
        p.push([2.3 + Math.cos(a) * ra * (1 - k) + Math.cos(b) * rb * k, Math.sin(a) * ra * (1 - k) + Math.sin(b) * rb * k]);
      }
    }
    if (kind === "heart") {
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        p.push([2.2 + 0.135 * 16 * Math.sin(a) ** 3, 0.135 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]);
      }
    }
    return p;
  }

  private addCoins(x: number, kind: string, n: number, yc: number, avoid: Bar[] = []) {
    const pts = this.coinShape(kind, n);
    const ys = pts.map((q) => q[1]);
    const lo = Math.min(...ys);
    const hi = Math.max(...ys);
    const base = clamp(yc - (lo + hi) / 2, FLOOR + 0.7 - lo, CEIL - 0.7 - hi);
    for (const [dx, dy] of pts) {
      const c = { x: x + dx, y: base + dy, pulled: false };
      // A coin never sits where reaching it would mean touching a bar.
      if (avoid.some((b) => (b.spin ? Math.hypot(c.x - b.x, c.y - b.y) - b.len / 2 : toBar(c.x, c.y, b)) < 1)) continue;
      this.coins.push(c);
    }
    return Math.max(...pts.map((q) => q[0]));
  }

  private fill() {
    while (this.next < this.x + VIEW) this.build();
  }

  private build() {
    const L = this.level;
    const x = this.next;
    const m = x * METRES;
    const diff = clamp(m / 3000, 0, 1);
    const room = this.room(x);
    this.chunk++;
    let len = 0;
    if (this.turbo > 0) {
      this.next = x + this.addCoins(x, this.pick(["line", "wave", "arc", "block"]), 14, this.rand(3, 7)) + 3;
      return;
    }
    const weights: [string, number][] = [
      ["coins", this.chunk < 3 ? 1 : 18],
      ["bars", this.chunk < 3 ? 0 : 34],
      ["mixed", this.chunk < 3 ? 0 : 34],
      ["comet", m > L.cometFrom ? 10 + diff * 12 : 0],
      ["laser", m > L.laserFrom ? 8 + diff * 9 : 0],
      ["spinner", m > L.spinnerFrom ? 8 + diff * 8 : 0],
    ];
    let roll = this.r() * weights.reduce((a, w) => a + w[1], 0);
    const type = weights.find((w) => (roll -= w[1]) <= 0)?.[0] ?? "coins";

    if (type === "coins") len = this.addCoins(x, this.pick(["line", "wave", "arc", "block", "star", "heart"]), 8 + Math.floor(this.r() * 8), this.rand(2.5, 7.5)) + room * 0.6;
    else if (type === "comet") {
      this.triggers.push({ x, what: "comet", n: 1 + Math.floor(this.r() * (1 + diff * (L.gap < 1.3 ? 3 : 1))) });
      len = this.addCoins(x + 3, "line", 8, this.rand(3, 7)) + room * 1.2;
    } else if (type === "laser") {
      this.triggers.push({ x, what: "laser", n: this.r() < 0.35 + diff * 0.3 ? 2 : 1 });
      // Nothing else to dodge until the beams have gone.
      len = this.speedAt(x) * (L.warn + 1.6) + room * 0.5;
    } else {
      const n = type === "spinner" ? 1 + Math.floor(this.r() * 2) : 1 + Math.floor(this.r() * (2 + diff * 2));
      const bars: Bar[] = [];
      for (let i = 0; i < n; i++) bars.push(this.addBar(x + i * room, type === "spinner", diff));
      len = n * room;
      if (type === "mixed") this.addCoins(x - 1, this.pick(["line", "wave", "arc"]), Math.min(16, Math.floor(len / 0.85)), this.rand(2, 8), bars);
    }
    this.next = x + len;

    if (this.chunk > 2 && this.r() < L.pickups) {
      const w: [PickupKind, number][] = [
        ["heart", this.hearts < L.hearts ? 34 : 0],
        ["shield", 22],
        ["magnet", 20],
        ["double", 14],
        ["box", 24],
        ["turbo", m > 120 ? 12 : 0],
      ];
      let q = this.r() * w.reduce((a, k) => a + k[1], 0);
      const kind = w.find((k) => (q -= k[1]) <= 0)?.[0] ?? "magnet";
      this.pickups.push({ x: this.next + 1, y: this.rand(2, 8), kind, id: this.id++ });
      this.next += Math.max(4, room * 0.5);
    }
  }

  private speedAt(x: number) {
    const [from, to, over] = this.level.speed;
    return from + (to - from) * (1 - Math.exp((-x * METRES) / over));
  }

  // --- Playing ----------------------------------------------------------------------------------

  step(dt: number, held: boolean) {
    if (this.over) return;
    const L = this.level;
    this.time += dt;
    const press = held && !this.wasHeld;
    this.wasHeld = held;
    if (held) this.lastPress = this.time;

    this.speed = ease(this.speed, this.speedAt(this.x) * (this.turbo > 0 ? 2.3 : 1), this.turbo > 0 ? 3 : 1.5, dt);
    const wasGrounded = this.grounded;
    if (this.turbo > 0) {
      this.turbo -= dt;
      this.y = ease(this.y, 5, 4, dt);
      this.vy = 0;
      this.grounded = false;
      if (this.turbo <= 0) {
        this.turbo = 0;
        this.safe = Math.max(this.safe, 1.6);
        // Clear the way so nobody lands straight in a bar.
        this.bars = this.bars.filter((b) => b.x < this.x || b.x > this.x + this.room(this.x) * 1.4);
        this.events.push({ t: "turbo-end" });
      }
    } else if (this.ride === "buggy") {
      if (press && this.jumps < 2) {
        this.vy = this.jumps ? 13.5 : 16;
        this.jumps++;
        this.grounded = false;
        this.events.push({ t: "jump" });
      }
      this.vy -= (!held && this.vy > 5 ? 80 : 40) * dt;
      this.y += this.vy * dt;
      if (this.y <= SHIP) {
        this.y = SHIP;
        this.vy = 0;
        this.jumps = 0;
        this.grounded = true;
      }
      if (this.y > CEIL - 0.7) {
        this.y = CEIL - 0.7;
        this.vy = Math.min(0, this.vy);
      }
    } else {
      const soft = this.ride === "glider" ? 0.72 : 1;
      let a = held ? L.lift : -L.gravity;
      // The co-pilot helps a child who is playing; it does not play for them.
      if (L.assist && !held && this.time - this.lastPress < 3.5) a += this.copilot() * L.assist;
      this.vy = clamp(this.vy + a * soft * dt, -L.maxDown * soft, L.maxUp * soft);
      this.y += this.vy * dt;
      this.grounded = false;
      if (this.y <= SHIP) {
        this.y = SHIP;
        this.vy = Math.max(0, this.vy);
        this.grounded = true;
      }
      if (this.y > CEIL - SHIP) {
        this.y = CEIL - SHIP;
        this.vy = Math.min(0, this.vy);
      }
    }
    if (this.grounded && !wasGrounded) this.events.push({ t: "land" });

    this.x += this.speed * dt;
    const m = this.metres;
    this.stats.dist = m;
    if (this.grounded) this.airFrom = m;
    else this.stats.air = Math.max(this.stats.air, m - this.airFrom);
    const world = Math.floor(m / WORLD_METRES);
    if (world !== this.world) {
      this.world = world;
      this.events.push({ t: "world", world: world % WORLDS });
    }
    this.magnet = Math.max(0, this.magnet - dt);
    this.double = Math.max(0, this.double - dt);
    this.safe = Math.max(0, this.safe - dt);
    this.streakT -= dt;
    if (this.streakT <= 0) this.streak = 0;
    this.fill();
    this.touchCoins(dt);
    this.touchPickups();
    this.touchBars(dt);
    this.runTriggers();
    this.runComets(dt);
    this.runLasers(dt);
  }

  /** Little ones get a nudge up or down when a bar is coming and they aren't pressing. */
  private copilot() {
    const r = this.radius + 0.95;
    // Two bars in three: the child still has some flying to do.
    const b = this.bars.find((q) => q.id % 3 !== 0 && q.x + q.len / 2 > this.x - 0.6 && q.x - q.len / 2 < this.x + this.speed * 1.15);
    if (!b) return this.y < 1.4 ? this.level.gravity * 1.15 : 0;
    const ext = (Math.abs(Math.sin(b.ang)) * b.len) / 2 + r;
    if (Math.abs(this.y - b.y) > ext) return this.y > b.y ? this.level.gravity * (this.y - b.y < ext + 0.7 ? 1.25 : 0.9) : 0;
    const over = b.y + ext;
    const goUp = over < CEIL - 0.8 && (this.y >= b.y - 0.4 || b.y - ext < 0.8);
    return goUp ? this.level.gravity * 2.5 : 0;
  }

  private touchCoins(dt: number) {
    const reach = this.magnet > 0 || this.turbo > 0 ? 6.5 : this.level.pull;
    const r = this.radius + 0.5;
    this.coins = this.coins.filter((c) => {
      if (c.x < this.x - 9) return false;
      const dx = this.x - c.x;
      const dy = this.y - c.y;
      const d = Math.hypot(dx, dy);
      if (d < reach) c.pulled = true;
      if (c.pulled && d > 0.01) {
        const s = Math.min(d, (this.speed + 17) * dt);
        c.x += (dx / d) * s;
        c.y += (dy / d) * s;
      }
      if (d > r) return true;
      this.stats.coins += this.double > 0 ? 2 : 1;
      this.streak++;
      this.streakT = 0.6;
      this.events.push({ t: "coin", x: c.x, y: c.y, streak: this.streak });
      return false;
    });
  }

  private touchPickups() {
    this.pickups = this.pickups.filter((p) => {
      if (p.x < this.x - 9) return false;
      if (Math.hypot(p.x - this.x, p.y - this.y) > this.radius + 0.85 + this.level.pull * 0.3) return true;
      this.stats.pickups++;
      this.events.push({ t: "pickup", kind: p.kind, x: p.x, y: p.y });
      if (p.kind === "shield") this.shield = true;
      if (p.kind === "magnet") this.magnet = this.power.magnet;
      if (p.kind === "double") this.double = this.power.double;
      if (p.kind === "heart") this.hearts = Math.min(this.level.hearts, this.hearts + 1);
      if (p.kind === "turbo") {
        this.turbo = this.power.turbo;
        this.comets = [];
        this.lasers = [];
      }
      if (p.kind === "box") {
        this.stats.boxes++;
        this.ride = this.r() < 0.5 ? "buggy" : "glider";
        this.jumps = 1;
        this.safe = Math.max(this.safe, 1);
        this.events.push({ t: "ride", ride: this.ride });
      }
      return false;
    });
  }

  private touchBars(dt: number) {
    for (const b of this.bars) {
      b.ang += b.spin * dt;
      if (b.dead || Math.abs(b.x - this.x) > b.len / 2 + 2.5) continue;
      const d = toBar(this.x, this.y, b);
      b.near = Math.min(b.near, d);
      if (d < this.radius + 0.16) {
        if (this.turbo > 0) {
          b.dead = true;
          this.stats.smashed++;
          this.events.push({ t: "smash", x: b.x, y: b.y });
        } else this.hurt(b.spin ? "spinner" : "bar");
      }
      if (!b.passed && b.x + (Math.abs(Math.cos(b.ang)) * b.len) / 2 < this.x - 0.6) {
        b.passed = true;
        if (b.near > this.radius + 0.16 && b.near < this.radius + 0.75) {
          this.stats.near++;
          this.events.push({ t: "near", x: this.x, y: this.y });
        }
      }
    }
    this.bars = this.bars.filter((b) => b.x > this.x - 14 && !b.dead);
  }

  private runTriggers() {
    this.triggers = this.triggers.filter((g) => {
      if (g.x > this.x + 16) return true;
      if (this.turbo > 0) return false;
      if (g.what === "comet") {
        for (let i = 0; i < g.n; i++) this.comets.push({ y: clamp(this.y + (i ? this.rand(-3, 3) : 0), 0.8, 9.2), dx: 40, t: -i * 0.7, phase: "warn", track: i === 0, id: this.id++ });
      } else {
        const rows = g.n === 1 ? [this.pick([2.4, 5, 7.6])] : this.pick([[1.6, 5], [5, 8.4], [1.6, 8.4]]);
        for (const y of rows) this.lasers.push({ y, t: 0, phase: "warn", id: this.id++ });
        this.events.push({ t: "laser-warn" });
      }
      return false;
    });
  }

  private runComets(dt: number) {
    const L = this.level;
    this.comets = this.comets.filter((c) => {
      const before = c.t;
      c.t += dt;
      if (c.t < 0) return true;
      if (before <= 0) this.events.push({ t: "comet-warn" });
      if (c.phase === "warn") {
        // Follows the ship at first, then locks so there is always time to move.
        if (c.track && c.t < L.warn * 0.55) c.y = ease(c.y, clamp(this.y, 0.8, 9.2), 3, dt);
        if (c.t >= L.warn) {
          c.phase = "fly";
          this.events.push({ t: "comet-fly" });
        }
        return true;
      }
      c.dx -= (16 + this.speed * 0.9) * dt;
      if (Math.hypot(c.dx, c.y - this.y) < this.radius + 0.5) {
        this.hurt("comet");
        return false;
      }
      if (c.dx < -9) {
        this.stats.comets++;
        return false;
      }
      return true;
    });
  }

  private runLasers(dt: number) {
    this.lasers = this.lasers.filter((l) => {
      l.t += dt;
      if (l.phase === "warn" && l.t >= this.level.warn) {
        l.phase = "fire";
        l.t = 0;
        this.events.push({ t: "laser-fire" });
      }
      if (l.phase === "fire") {
        if (Math.abs(l.y - this.y) < this.radius + 0.28) this.hurt("laser");
        if (l.t > 1) {
          this.stats.lasers++;
          return false;
        }
      }
      return true;
    });
  }

  private hurt(by: "bar" | "spinner" | "comet" | "laser") {
    if (this.safe > 0 || this.turbo > 0 || this.over) return;
    if (this.ride || this.shield) {
      const saved = this.ride ? "ride" : "shield";
      if (this.ride) this.ride = null;
      else this.shield = false;
      this.safe = 1.6;
      this.vy = 4;
      this.events.push({ t: "hurt", left: this.hearts, saved });
      return;
    }
    this.hearts--;
    this.safe = this.level.assist ? 2.6 : 2;
    this.events.push({ t: "hurt", left: this.hearts, saved: null });
    if (this.hearts <= 0) {
      this.over = true;
      this.events.push({ t: "over", by });
    }
  }
}
