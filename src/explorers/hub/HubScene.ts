/**
 * The animated world map: a floating toy island with one landmark per world.
 * Swipe to spin the island, tap a landmark to visit. The chosen buddy waves
 * from the middle; clouds drift and landmarks bob so nothing is ever static.
 */
import { CreateScreenshotUsingRenderTargetAsync } from '@babylonjs/core/Misc/screenshotTools';
import { RigAnimator } from '../../animations/RigAnimator';
import { HEROES, HERO_ORDER } from '../../characters/heroes';
import { buildHero, type Rig } from '../../characters/models';
import type { HeroId } from '../../core/types';
import { Matrix, Mesh, Scene, TargetCamera, TransformNode, Vector3 } from '../../engine/babylon';
import type { EngineHost } from '../../engine/EngineHost';
import { damp, easeInOut } from '../../utilities/math';
import { CanvasPointer } from '../ui/Pointer';
import { cloud, islandGround, pickProxy, PropBatch } from '../worlds/kit';
import { WORLDS, type WorldId } from '../worlds/registry';
import { castShadows, createStage, type WorldStage } from '../worlds/stage';
import { buildLandmark, scatterDecor, type Landmark } from './landmarks';

const RING = 10.5;
const ISLAND = 17;

interface Spot {
  id: WorldId;
  angle: number;
  lm: Landmark;
  proxy: Mesh;
  wiggle: number;
}

export class HubScene {
  readonly stage: WorldStage;
  get scene(): Scene {
    return this.stage.scene;
  }
  private spots: Spot[] = [];
  private buddy: { rig: Rig; anim: RigAnimator; id: HeroId } | null = null;
  private buddyProxy: Mesh;
  private buddyNode: TransformNode;
  private clouds: { m: Mesh; speed: number; r: number; a: number; y: number }[] = [];
  private yaw = 0;
  private yawVel = 0.0;
  private idle = 0;
  private time = 0;
  private flying: { t: number; from: Vector3; to: Vector3; fromT: Vector3; toT: Vector3; done: () => void } | null = null;
  private pointer: CanvasPointer;
  private intro = 1;
  /** Seconds since the map appeared (drives the landmark pop-in). */
  private popT = 0;
  private popped = new Set<string>();
  private focusYaw: number | null = null;
  private readonly calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Called when a child taps a world or the buddy. */
  onPick: ((id: WorldId | 'buddy') => void) | null = null;
  enabled = true;

  constructor(host: EngineHost, buddy: HeroId, hidden: string[]) {
    this.stage = createStage(host, 'hub');
    const { scene, mats } = this.stage;
    islandGround(scene, mats, ISLAND);
    const avoid = [{ x: 0, z: 0, r: 3 }];
    WORLDS.forEach((w, i) => {
      const angle = (i / WORLDS.length) * Math.PI * 2 - Math.PI / 2;
      const lm = buildLandmark(scene, mats, w.id, w.colour);
      const x = Math.cos(angle) * RING;
      const z = Math.sin(angle) * RING;
      lm.root.position.set(x, 0, z);
      // Face the island centre so fronts look outwards towards the camera ring.
      lm.root.rotation.y = -angle - Math.PI / 2;
      const proxy = pickProxy(scene, `pick_${w.id}`, 6, lm.root, 1.6);
      proxy.metadata = { world: w.id };
      this.spots.push({ id: w.id, angle, lm, proxy, wiggle: 0 });
      avoid.push({ x, z, r: 3.4 });
      if (hidden.includes(w.id)) lm.root.setEnabled(false);
    });
    scatterDecor(scene, mats, ISLAND - 1, avoid);
    // Central hill with a flag, where the buddy stands.
    const hb = new PropBatch(scene);
    hb.ball('#7AD86F', 0, -0.4, 0, 5.4, 1.8, 5.4, 24);
    hb.cyl('#8A5A3A', 1.2, 1.4, 0.6, 0.1, 0.1, 2.6, 6);
    hb.box('#FFD23F', 1.65, 2.4, 0.6, 0.9, 0.6, 0.05);
    hb.merge('hubHill', mats);
    this.buddyNode = new TransformNode('buddyNode', scene);
    this.buddyNode.position.set(0, 0.45, -0.4);
    this.buddyProxy = pickProxy(scene, 'pick_buddy', 3, this.buddyNode, 1);
    this.buddyProxy.metadata = { world: 'buddy' };
    this.setBuddy(buddy);
    for (let i = 0; i < 7; i++) {
      const m = cloud(scene, mats, `cloud${i}`, 0.9 + (i % 3) * 0.35);
      if (!m) continue;
      this.clouds.push({ m, speed: 0.02 + (i % 4) * 0.008, r: 22 + (i % 3) * 6, a: i * 0.9, y: 11 + (i % 4) * 2.2 });
    }
    mats.freezeAll();
    this.pointer = new CanvasPointer(host.canvas);
    this.pointer.handlers = {
      move: (_x, _y, dx) => {
        if (!this.enabled || this.flying) return;
        this.yawVel = -dx * 0.006;
        this.yaw += this.yawVel;
        this.idle = 0;
      },
      tap: (x, y) => this.tap(x, y),
    };
    scene.onBeforeRenderObservable.add(() => this.update());
    this.placeCamera(1);
  }

  setBuddy(id: HeroId): void {
    if (this.buddy?.id === id) return;
    if (this.buddy) this.buddy.rig.root.dispose();
    const rig = buildHero(this.scene, this.stage.mats, HEROES[id], !this.stage.low);
    rig.root.parent = this.buddyNode;
    castShadows(this.stage, rig);
    this.buddy = { rig, anim: new RigAnimator(rig), id };
    this.buddy.anim.play('wave', 1.4);
  }

  cheerBuddy(): void {
    this.buddy?.anim.play('celebrate', 1.6);
  }

  setHidden(hidden: string[]): void {
    this.spots.forEach((s) => s.lm.root.setEnabled(!hidden.includes(s.id)));
  }

  private tap(x: number, y: number): void {
    if (!this.enabled || this.flying) return;
    const hit = this.scene.pick(x, y, (m) => m.isPickable && m.isEnabled() && !!m.metadata?.world);
    const id = hit?.pickedMesh?.metadata?.world as WorldId | 'buddy' | undefined;
    if (!id) return;
    if (id === 'buddy') {
      this.buddy?.anim.play(Math.random() > 0.5 ? 'hop' : 'wave', 1.3);
      this.stage.particles.burst('sparkle', this.buddyNode.position.add(new Vector3(0, 2, 0)), 14, '#FFE066', '#FFFFFF');
    } else {
      const s = this.spots.find((sp) => sp.id === id);
      if (s) {
        s.wiggle = 1;
        this.stage.particles.burst('sparkle', s.lm.root.position.add(new Vector3(0, 3, 0)), 22, '#FFE066', '#FF9CBC');
      }
    }
    this.onPick?.(id);
  }

  /** Rotate the island so a world faces the camera, then swoop in. */
  flyTo(id: WorldId): Promise<void> {
    const s = this.spots.find((sp) => sp.id === id);
    if (!s) return Promise.resolve();
    return new Promise((resolve) => {
      const target = s.lm.root.position;
      const from = this.stage.camera.position.clone();
      const dir = new Vector3(target.x, 0, target.z).normalize();
      const to = target.add(dir.scale(7)).add(new Vector3(0, 3.2, 0));
      this.flying = { t: 0, from, to, fromT: new Vector3(0, 1.5, 0), toT: target.add(new Vector3(0, 1.6, 0)), done: resolve };
    });
  }

  /** Back to the overview after returning from a world. */
  reset(): void {
    this.flying = null;
    this.intro = 1;
    this.popT = 0;
    this.popped.clear();
    this.focusYaw = null;
    this.placeCamera(1);
  }

  /** Turn the island so a world faces the camera (while its intro card is open). */
  focus(id: WorldId | null): void {
    const s = id ? this.spots.find((sp) => sp.id === id) : null;
    if (!s) {
      this.focusYaw = null;
      return;
    }
    let target = s.angle + Math.PI / 2;
    while (target - this.yaw > Math.PI) target -= Math.PI * 2;
    while (target - this.yaw < -Math.PI) target += Math.PI * 2;
    this.focusYaw = target;
    s.wiggle = 1;
  }

  private placeCamera(introK: number): void {
    const r = 25 + introK * 12;
    const hgt = 13 + introK * 8;
    const cam = this.stage.camera;
    cam.position.set(Math.sin(this.yaw) * r, hgt, -Math.cos(this.yaw) * r);
    cam.setTarget(new Vector3(0, 1.2 - introK, 0));
  }

  private update(): void {
    const dt = Math.min(this.scene.getEngine().getDeltaTime() / 1000, 0.05);
    this.time += dt;
    this.idle += dt;
    this.intro = damp(this.intro, 0, 1.6, dt);
    this.popT += dt;
    if (this.flying) {
      const f = this.flying;
      f.t = Math.min(1, f.t + dt / 1.3);
      const k = easeInOut(f.t);
      const cam = this.stage.camera;
      cam.position = Vector3.Lerp(f.from, f.to, k);
      cam.setTarget(Vector3.Lerp(f.fromT, f.toT, k));
      if (f.t >= 1) {
        const done = f.done;
        f.done = () => undefined;
        done();
      }
    } else {
      // Gentle auto-spin when nobody is touching; inertia after a swipe.
      if (this.focusYaw !== null) {
        this.yawVel = 0;
        this.idle = 0;
        this.yaw = damp(this.yaw, this.focusYaw, 3, dt);
      } else if (this.idle > 4) this.yawVel = damp(this.yawVel, 0.0018, 1, dt);
      else this.yawVel = damp(this.yawVel, 0, 3, dt);
      this.yaw += this.yawVel;
      this.placeCamera(easeInOut(this.intro));
    }
    this.spots.forEach((s, i) => {
      s.wiggle = Math.max(0, s.wiggle - dt * 1.4);
      const w = Math.sin(this.time * 18) * s.wiggle * 0.12;
      // Landmarks pop up one after another when the map opens (springy overshoot).
      const pk = this.calm ? 1 : Math.min(1, Math.max(0, (this.popT - 0.35 - i * 0.16) / 0.65));
      const pop = pk >= 1 ? 1 : pk <= 0 ? 0.001 : 1 - Math.cos(pk * Math.PI * 2.5) * Math.exp(-pk * 5);
      if (pk > 0.15 && !this.popped.has(s.id)) {
        this.popped.add(s.id);
        if (!this.calm) this.stage.particles.burst('sparkle', s.lm.root.position.add(new Vector3(0, 2.4, 0)), 14, '#FFFFFF', WORLDS[i]?.colour ?? '#FFE066');
      }
      s.lm.root.scaling.setAll(pop * (1 + s.wiggle * 0.12 + Math.sin(this.time * 1.4 + s.angle) * 0.015));
      s.lm.root.rotation.z = w;
      for (const m of s.lm.movers) {
        if (m.kind === 'bob') m.node.position.y = m.base + Math.sin(this.time * 1.6 + m.phase) * 0.18;
        else if (m.kind === 'spin') m.node.rotation.y += dt * 2.4;
        else m.node.rotation.z = Math.sin(this.time * 1.8 + m.phase) * 0.12;
      }
    });
    for (const c of this.clouds) {
      c.a += c.speed * dt;
      c.m.position.set(Math.cos(c.a) * c.r, c.y + Math.sin(this.time * 0.4 + c.a) * 0.4, Math.sin(c.a) * c.r);
    }
    if (this.buddy) {
      // Buddy turns to face the camera.
      const cam = this.stage.camera.position;
      this.buddyNode.rotation.y = Math.atan2(-cam.x, -cam.z);
      this.buddy.anim.state = 'idle';
      this.buddy.anim.update(dt);
      if (Math.sin(this.time * 0.37) > 0.997) this.buddy.anim.play('wave', 1.3);
    }
  }

  /** Screen position of a world's landmark, for tests and hint arrows. */
  screenPoint(id: WorldId | 'buddy'): { x: number; y: number } | null {
    const node = id === 'buddy' ? this.buddyNode : this.spots.find((s) => s.id === id)?.lm.root;
    if (!node) return null;
    return projectToScreen(this.scene, node.getAbsolutePosition().add(new Vector3(0, 1.6, 0)));
  }

  /** Square close-ups of each buddy for the picker (rendered off to the side). */
  async portraits(): Promise<Record<HeroId, string>> {
    const out = {} as Record<HeroId, string>;
    const scene = this.scene;
    const rigs = HERO_ORDER.map((id, i) => {
      const rig = buildHero(scene, this.stage.mats, HEROES[id], !this.stage.low);
      rig.root.position.set(200 + i * 6, 0, 200);
      const anim = new RigAnimator(rig);
      anim.update(0.016);
      return rig;
    });
    const cam = new TargetCamera('portraitCam', Vector3.Zero(), scene);
    cam.fov = 0.55;
    cam.minZ = 0.3;
    cam.maxZ = 100;
    try {
      await scene.whenReadyAsync();
      for (let i = 0; i < HERO_ORDER.length; i++) {
        const x = 200 + i * 6;
        cam.position.set(x, 1.45, 195.8);
        cam.setTarget(new Vector3(x, 1.15, 200));
        try {
          out[HERO_ORDER[i]] = await CreateScreenshotUsingRenderTargetAsync(scene.getEngine(), cam, { width: 320, height: 320 }, 'image/png', 4, true);
        } catch {
          out[HERO_ORDER[i]] = '';
        }
      }
    } finally {
      cam.dispose();
      rigs.forEach((r) => r.root.dispose());
    }
    return out;
  }

  render(): void {
    this.scene.render();
  }

  dispose(): void {
    this.pointer.dispose();
    this.scene.dispose();
  }
}

export function projectToScreen(scene: Scene, p: Vector3): { x: number; y: number } {
  const engine = scene.getEngine();
  const cam = scene.activeCamera!;
  const vp = cam.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight());
  const s = Vector3.Project(p, Matrix.Identity(), scene.getTransformMatrix(), vp);
  const k = engine.getHardwareScalingLevel();
  return { x: s.x * k, y: s.y * k };
}
