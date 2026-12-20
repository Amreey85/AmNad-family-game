/**
 * Shared base for the playable 3D worlds (Number Kingdom, Animal Safari,
 * Letter Lane). Holds the stage, camera shots and flights, the animated
 * cast, drifting clouds and touch input, so each world only describes its
 * own scenery and games.
 */
import { RigAnimator } from '../../animations/RigAnimator';
import type { Sfx } from '../../audio/AudioManager';
import { HEROES } from '../../characters/heroes';
import { buildHero, type Rig } from '../../characters/models';
import type { HeroId } from '../../core/types';
import { Mesh, Scene, Vector3 } from '../../engine/babylon';
import type { EngineHost } from '../../engine/EngineHost';
import { clamp, damp, easeInOut } from '../../utilities/math';
import type { GameId } from '../store/progress';
import { CanvasPointer } from '../ui/Pointer';
import { cloud, pickProxy } from './kit';
import { castShadows, createStage, type WorldStage } from './stage';

/** What a world needs from the app shell. */
export interface WorldHost {
  say(keys: string | string[], gap?: number): Promise<void>;
  sfx(s: Sfx): void;
  praise(): Promise<void>;
  roundsDone(game: GameId): number;
  roundDone(game: GameId, stars: number): void;
  onModeChange(mode: string): void;
  /** Big animated number over the scene (counting motion graphic). */
  bigNumber(n: number, colour?: string): void;
  /** Record meeting a safari animal; true when it is a new friend. */
  animalMet(id: string): boolean;
  hasMet(id: string): boolean;
  /** Play a recorded sound effect (animal calls). */
  effect(url: string): Promise<void>;
  /** Toy instruments (Music and Dance World). */
  drum(i: number): void;
  xylo(note: string): void;
  /** Background music on (the world's song) or resting. */
  music(on: boolean): void;
}

/** The contract every playable world scene fulfils for the app shell. */
export interface WorldScene {
  readonly scene: Scene;
  mode: string;
  enabled: boolean;
  speaking: boolean;
  readonly cameraMoving: boolean;
  enter(first: boolean): Promise<void>;
  startGame(id: GameId): Promise<void>;
  setMode(mode: 'menu'): void;
  repeatPrompt(): void;
  setBuddy(id: HeroId): void;
  debug(): unknown;
  render(): void;
  dispose(): void;
}

export interface CamShot {
  pos: Vector3;
  target: Vector3;
}

export interface Actor {
  rig: Rig;
  anim: RigAnimator;
  talk: number;
  home: Vector3;
  /** Faces the camera when idle (false: keeps its own rotation). */
  faceCam: boolean;
  /** Runs on the spot and slides between lanes (Letter Lane). */
  run?: boolean;
}

/** Stars for a round: 3 for mostly first tries, never fewer than 1. */
export function starsFor(firstTry: number, total: number): number {
  if (total <= 0) return 1;
  const r = firstTry / total;
  return r >= 0.8 ? 3 : r >= 0.5 ? 2 : 1;
}

/** Small deterministic random generator (so tests can reason about rounds). */
export function rand(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function shuffle<T>(arr: T[], r: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export abstract class BaseWorld implements WorldScene {
  readonly stage: WorldStage;
  get scene(): Scene {
    return this.stage.scene;
  }
  mode = 'menu';
  enabled = true;
  speaking = false;
  protected time = 0;
  protected actors: Actor[] = [];
  protected buddy!: Actor;
  protected buddyId: HeroId;
  protected pointer: CanvasPointer;
  protected cam: { from: CamShot; to: CamShot; t: number; dur: number } | null = null;
  protected camTarget = new Vector3();
  protected clouds: { m: Mesh; speed: number; x: number; y: number; z: number }[] = [];
  protected roundToken = 0;
  protected busy = false;
  protected rng = rand(Date.now() % 100000);
  /** Where the buddy stands in each mode. */
  protected abstract buddySpots: Record<string, Vector3>;
  protected abstract shot(mode: string): CamShot;

  constructor(host: EngineHost, protected ctx: WorldHost, buddy: HeroId, name: string, skyTop: string) {
    this.buddyId = buddy;
    this.stage = createStage(host, name, skyTop);
    this.pointer = new CanvasPointer(host.canvas);
    this.pointer.handlers = {
      down: (x, y) => this.enabled && this.onDown(x, y),
      move: (x, y) => this.enabled && this.onMove(x, y),
      up: (x, y, drag) => this.enabled && this.onUp(x, y, drag),
      tap: (x, y) => {
        if (this.enabled) this.onTap(x, y);
      },
    };
    this.scene.onBeforeRenderObservable.add(() => this.tick());
  }

  // ------------------------------------------------------------- cast

  protected actor(rig: Rig, x: number, y: number, z: number, faceCam = true): Actor {
    rig.root.position.set(x, y, z);
    castShadows(this.stage, rig);
    const a: Actor = { rig, anim: new RigAnimator(rig), talk: 0, home: new Vector3(x, y, z), faceCam };
    this.actors.push(a);
    return a;
  }

  setBuddy(id: HeroId): void {
    if (this.buddy && this.buddyId === id) return;
    if (this.buddy) {
      this.actors = this.actors.filter((a) => a !== this.buddy);
      this.buddy.rig.root.dispose();
    }
    this.buddyId = id;
    const rig = buildHero(this.scene, this.stage.mats, HEROES[id], !this.stage.low);
    const spot = this.buddySpots[this.mode] ?? this.buddySpots.menu;
    this.buddy = this.actor(rig, spot.x, spot.y, spot.z);
    const p = pickProxy(this.scene, 'pickBuddy', 2.4, rig.root, 1);
    p.metadata = { actor: 'buddy' };
  }

  protected addClouds(n: number, y = 13): void {
    for (let i = 0; i < n; i++) {
      const m = cloud(this.scene, this.stage.mats, `${this.scene.uid}cloud${i}`, 1 + (i % 3) * 0.3);
      if (m) this.clouds.push({ m, speed: 0.25 + (i % 3) * 0.12, x: -40 + i * 15, y: y + (i % 3) * 2, z: 30 + (i % 2) * 8 });
    }
  }

  // ------------------------------------------------------------- modes

  setMode(mode: string): void {
    this.roundToken++;
    this.busy = false;
    this.mode = mode;
    this.clearGame();
    this.ctx.onModeChange(mode);
    this.flyTo(this.shot(mode), 1.4);
    const spot = this.buddySpots[mode] ?? this.buddySpots.menu;
    this.buddy.home.copyFrom(spot);
  }

  abstract enter(first: boolean): Promise<void>;
  abstract startGame(id: GameId): Promise<void>;
  abstract repeatPrompt(): void;
  abstract debug(): unknown;
  /** Remove the current game's props. */
  protected abstract clearGame(): void;
  /** Per-frame world animation. */
  protected abstract update(dt: number): void;
  protected abstract onTap(x: number, y: number): void;
  protected onDown(_x: number, _y: number): void {}
  protected onMove(_x: number, _y: number): void {}
  protected onUp(_x: number, _y: number, _drag: boolean): void {}

  /** A question token: returns false once the round has moved on. */
  protected wait(ms: number, token = this.roundToken): Promise<boolean> {
    return new Promise((r) => setTimeout(() => r(token === this.roundToken), ms));
  }

  protected pick(x: number, y: number) {
    return this.scene.pick(x, y, (m) => m.isPickable && m.isEnabled() && !!m.metadata);
  }

  /** Who talks while the narrator speaks (lip-flap). */
  protected talker(): Actor | null {
    return null;
  }

  // ------------------------------------------------------------- camera & frame

  protected setCamera(s: CamShot): void {
    this.stage.camera.position.copyFrom(s.pos);
    this.camTarget = s.target.clone();
    this.stage.camera.setTarget(this.camTarget);
  }

  protected flyTo(to: CamShot, dur: number): void {
    this.cam = { from: { pos: this.stage.camera.position.clone(), target: this.camTarget.clone() }, to, t: 0, dur };
  }

  get cameraMoving(): boolean {
    return !!this.cam;
  }

  private tick(): void {
    const dt = Math.min(this.scene.getEngine().getDeltaTime() / 1000, 0.05);
    this.time += dt;
    if (this.cam) {
      const c = this.cam;
      c.t = Math.min(1, c.t + dt / c.dur);
      const k = easeInOut(c.t);
      this.stage.camera.position = Vector3.Lerp(c.from.pos, c.to.pos, k);
      this.camTarget = Vector3.Lerp(c.from.target, c.to.target, k);
      this.stage.camera.setTarget(this.camTarget);
      if (c.t >= 1) this.cam = null;
    } else {
      const base = this.shot(this.mode);
      const sway = Math.sin(this.time * 0.3) * 0.3;
      this.stage.camera.position.set(base.pos.x + sway, base.pos.y + Math.sin(this.time * 0.23) * 0.1, base.pos.z);
      this.camTarget = base.target.clone();
      this.stage.camera.setTarget(this.camTarget);
    }
    const camPos = this.stage.camera.position;
    const talker = this.speaking ? this.talker() : null;
    if (talker) talker.talk = 0.15;
    for (const a of this.actors) {
      const p = a.rig.root.position;
      const toHome = a.home.subtract(p);
      toHome.y = 0;
      const dist = toHome.length();
      if (a.run) {
        p.x = damp(p.x, a.home.x, 9, dt);
        p.z = damp(p.z, a.home.z, 9, dt);
        p.y = damp(p.y, a.home.y, 8, dt);
        a.anim.state = 'run';
        a.anim.speed = 1;
        a.anim.facing = 0;
      } else if (dist > 0.1) {
        p.addInPlace(toHome.normalize().scale(Math.min(dist, dt * 4.2)));
        p.y = damp(p.y, a.home.y, 8, dt);
        a.anim.state = dist > 2.5 ? 'run' : 'walk';
        a.anim.speed = dist > 2.5 ? 1 : 0.6;
        a.anim.facing = toHome.x > 0 ? 1 : -1;
      } else {
        p.y = damp(p.y, a.home.y, 8, dt);
        a.anim.state = 'idle';
        a.anim.facing = 0;
        if (a.faceCam) a.rig.root.rotation.y = damp(a.rig.root.rotation.y, Math.atan2(-(camPos.x - p.x), -(camPos.z - p.z)), 4, dt);
      }
      a.talk = Math.max(0, a.talk - dt);
      const tk = a.talk > 0 ? Math.abs(Math.sin(this.time * 14)) * 0.06 : 0;
      a.rig.head.scaling.y = 1 - tk;
      a.rig.head.scaling.x = 1 + tk * 0.5;
      a.anim.update(dt);
    }
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > 55) c.x = -55;
      c.m.position.set(c.x, c.y + Math.sin(this.time * 0.3 + c.z) * 0.3, c.z);
    }
    this.update(dt);
  }

  /** 0..1 progress of a value that started at `t0` and lasts `dur` seconds. */
  protected k(t: number, dur: number): number {
    return clamp(t / dur, 0, 1);
  }

  render(): void {
    this.scene.render();
  }

  dispose(): void {
    this.pointer.dispose();
    this.scene.dispose();
  }
}
