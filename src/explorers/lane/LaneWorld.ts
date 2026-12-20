/**
 * Letter Lane: an ABC runner. The buddy jogs down a three-lane meadow road
 * while letter boxes roll towards them. The narrator calls a letter; the
 * child taps a lane (or the letter box itself, or swipes) to steer into it.
 * Wrong letters bounce softly aside; a missed letter simply comes round
 * again. Nothing is lost and there is no timer pressure beyond the gentle roll.
 */
import type { HeroId } from '../../core/types';
import { Color3, CreateBox, Mesh, Plane, StandardMaterial, TransformNode, Vector3, type DynamicTexture } from '../../engine/babylon';
import type { EngineHost } from '../../engine/EngineHost';
import { clamp } from '../../utilities/math';
import { buildRound, letterInfo, voiceKeys, type ChoiceRound } from '../abc/letters';
import { projectToScreen } from '../hub/HubScene';
import type { GameId } from '../store/progress';
import { BaseWorld, shuffle, starsFor, type CamShot, type WorldHost } from '../worlds/BaseWorld';
import { bush, flower, glyphTexture, pine, PropBatch, tree } from '../worlds/kit';

export const LANES = [-2.6, 0, 2.6];
const SPAWN_Z = 46;
const CATCH_Z = 0.6;
const SHOT: CamShot = { pos: new Vector3(0, 4.6, -8.2), target: new Vector3(0, 1.3, 9) };

interface Item {
  letter: string;
  lane: number;
  node: TransformNode;
  box: Mesh;
  state: 'roll' | 'caught' | 'bounce' | 'gone';
  t: number;
  side: number;
}

interface Chunk {
  node: TransformNode;
  z: number;
}

/** Lane letters for one wave: the target plus two different letters, shuffled. */
export function laneWave(round: ChoiceRound, r: () => number): string[] {
  const others = round.choices.filter((c) => c !== round.target);
  const pool = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').filter((c) => c !== round.target && !others.includes(c));
  while (others.length < 2) others.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  return shuffle([round.target, others[0], others[1]], r);
}

/** Roll speed (world units per second): slow for beginners, a little brisker later. */
export function laneSpeed(roundsDone: number): number {
  return roundsDone < 1 ? 5.2 : roundsDone < 3 ? 6.2 : 7.2;
}

export class LaneWorld extends BaseWorld {
  private items: Item[] = [];
  private chunks: Chunk[] = [];
  private road!: StandardMaterial;
  private round: ChoiceRound[] = [];
  private q = 0;
  private misses = 0;
  private firstTry = 0;
  private lane = 1;
  private speed = 5.2;
  private rolling = false;
  private caught = 0;
  private glyphs = new Map<string, DynamicTexture>();
  private downX = 0;
  private downY = 0;
  private ground = Plane.FromPositionAndNormal(new Vector3(0, 0, 0), new Vector3(0, 1, 0));
  protected buddySpots: Record<string, Vector3> = { menu: new Vector3(0, 0, 0), lane: new Vector3(0, 0, 0) };

  constructor(host: EngineHost, ctx: WorldHost, buddy: HeroId) {
    super(host, ctx, buddy, 'lane', '#8FD3FF');
    this.buildWorld();
    this.setBuddy(buddy);
    this.stage.mats.freezeAll();
    this.setCamera(SHOT);
  }

  setBuddy(id: HeroId): void {
    super.setBuddy(id);
    this.buddy.faceCam = false;
    this.buddy.run = true;
    this.buddy.rig.root.rotation.y = Math.PI;
    this.buddy.home.set(LANES[this.lane], 0, 0);
  }

  protected shot(): CamShot {
    return SHOT;
  }

  private glyph(text: string, bg: string): DynamicTexture {
    const key = `${text}|${bg}`;
    let t = this.glyphs.get(key);
    if (!t) {
      t = glyphTexture(this.scene, `lg_${key}`, text, bg, '#FFFFFF', 256);
      this.glyphs.set(key, t);
    }
    return t;
  }

  // ------------------------------------------------------------- scenery

  private buildWorld(): void {
    const { scene, mats } = this.stage;
    // Endless meadow: a long grass strip and a road with a scrolling texture.
    const gb = new PropBatch(scene);
    gb.box('#8EDB78', 0, -0.06, 30, 90, 0.1, 120);
    gb.ball('#7AD86F', -26, -3, 70, 40, 16, 20, 18);
    gb.ball('#8EE07A', 24, -3, 74, 44, 18, 20, 18);
    gb.ball('#A7E58E', 0, -6, 92, 70, 22, 20, 18);
    gb.merge('laneGround', mats, { ao: false });
    const road = CreateBox('road', { width: 8.4, height: 0.06, depth: 120 }, scene);
    road.position.set(0, 0.02, 30);
    const rt = glyphTexture(scene, 'roadTex', '', '#F3E2B8', '#FFFFFF', 256);
    const ctx = rt.getContext() as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = '#F3E2B8';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#E8D3A2';
    for (let i = 0; i < 18; i++) ctx.fillRect((i * 53) % 256, (i * 97) % 256, 14, 10);
    ctx.fillStyle = '#FFFFFF';
    for (const x of [256 / 3, (256 * 2) / 3]) ctx.fillRect(x - 5, 20, 10, 90);
    for (const x of [256 / 3, (256 * 2) / 3]) ctx.fillRect(x - 5, 148, 10, 90);
    rt.update(true);
    rt.vScale = 14;
    this.road = new StandardMaterial('roadMat', scene);
    this.road.diffuseTexture = rt;
    this.road.emissiveColor = new Color3(0.3, 0.3, 0.3);
    this.road.specularColor = new Color3(0, 0, 0);
    road.material = this.road;
    road.isPickable = false;
    // Scenery chunks that scroll past and loop: trees, flowers, fences, arches.
    for (let i = 0; i < 7; i++) {
      const node = new TransformNode(`chunk${i}`, scene);
      const b = new PropBatch(scene);
      for (const side of [-1, 1]) {
        const x = side * (6.2 + (i % 3) * 1.4);
        if (i % 3 === 1) pine(b, x, 0, 1.1);
        else tree(b, x, 0, 1.1, i + (side > 0 ? 1 : 0));
        bush(b, side * 5, 4, 0.8);
        for (let k = 0; k < 4; k++) flower(b, side * (4.8 + k * 0.4), -3 + k * 2, i + k, 1.4);
        for (let k = 0; k < 4; k++) b.box('#FFFFFF', side * 4.6, 0.45, -4 + k * 2.2, 0.16, 0.9, 0.16);
        b.box('#FFFFFF', side * 4.6, 0.75, -0.7, 0.08, 0.12, 8.8);
      }
      if (i % 3 === 0) {
        // A rainbow arch over the road.
        ['#FF5D73', '#FFD23F', '#2EC27E', '#3A86FF'].forEach((c, k) => {
          const arch = b.torus(c, 0, 0, 0, 11 - k * 0.6, 0.3, 32);
          arch.rotation.x = 0;
        });
      }
      b.merge(`chunkMesh${i}`, mats, { parent: node });
      const z = i * 10;
      node.position.z = z;
      this.chunks.push({ node, z });
    }
    this.addClouds(5, 12);
  }

  // ------------------------------------------------------------- items

  private makeItem(letter: string, lane: number, lower: boolean, delay: number): Item {
    const node = new TransformNode(`item_${letter}`, this.scene);
    node.position.set(LANES[lane], 1.1, SPAWN_Z + delay);
    const info = letterInfo(letter);
    const box = CreateBox(`itemBox_${letter}`, { size: 1.5 }, this.scene);
    const m = new StandardMaterial(`itemMat_${letter}`, this.scene);
    m.diffuseTexture = this.glyph(lower ? info.lower : info.upper, info.colour);
    m.emissiveColor = new Color3(0.4, 0.4, 0.4);
    m.specularColor = new Color3(0.3, 0.3, 0.3);
    box.material = m;
    box.parent = node;
    box.metadata = { item: letter };
    box.isPickable = true;
    if (this.stage.shadows) this.stage.shadows.addShadowCaster(box, false);
    // A ribbon bow on top makes it read as a present.
    const rb = new PropBatch(this.scene);
    rb.box('#FFFFFF', 0, 0, 0, 1.56, 1.56, 0.22);
    rb.box('#FFFFFF', 0, 0, 0, 0.22, 1.56, 1.56);
    rb.ball('#FFFFFF', -0.2, 0.86, 0, 0.42, 0.26, 0.26, 8);
    rb.ball('#FFFFFF', 0.2, 0.86, 0, 0.42, 0.26, 0.26, 8);
    rb.merge(`ribbon_${letter}`, this.stage.mats, { ao: false, parent: node, emissive: 0.5 });
    return { letter, lane, node, box, state: 'roll', t: 0, side: 0 };
  }

  private clearItems(): void {
    this.items.forEach((i) => i.node.dispose());
    this.items = [];
  }

  private async wave(again = false): Promise<void> {
    const token = this.roundToken;
    this.clearItems();
    const r = this.round[this.q];
    if (!r) return;
    const letters = laneWave(r, this.rng);
    this.items = letters.map((l, i) => this.makeItem(l, i, r.lower, i * 0.01));
    this.rolling = false;
    this.ctx.sfx('whoosh');
    await this.ctx.say(again ? ['lane_miss', 'lane_prompt', voiceKeys.name(r.target)] : ['lane_prompt', voiceKeys.name(r.target)], 0.12);
    if (token !== this.roundToken) return;
    this.rolling = true;
  }

  private steer(lane: number): void {
    lane = clamp(lane, 0, 2);
    if (lane === this.lane) return;
    this.lane = lane;
    this.buddy.home.x = LANES[lane];
    this.ctx.sfx('jump');
  }

  private async resolve(): Promise<void> {
    const token = this.roundToken;
    const r = this.round[this.q];
    const mine = this.items.find((i) => i.lane === this.lane && i.state === 'roll');
    this.rolling = false;
    if (mine && mine.letter === r.target) {
      mine.state = 'caught';
      mine.t = 0;
      if (this.misses === 0) this.firstTry++;
      this.caught++;
      this.ctx.sfx('star');
      this.buddy.anim.play('celebrate', 1);
      this.stage.particles.burst('confetti', mine.node.position.add(new Vector3(0, 1, 0)), 30, letterInfo(r.target).colour, '#FFD23F');
      this.items.filter((i) => i !== mine).forEach((i) => ((i.state = 'bounce'), (i.side = i.lane === 0 ? -1 : 1), (i.t = 0)));
      await this.ctx.say(voiceKeys.name(r.target));
      if (token !== this.roundToken) return;
      await this.ctx.praise();
      if (token !== this.roundToken) return;
      this.q++;
      this.misses = 0;
      if (this.q >= this.round.length) return this.finish();
      void this.wave();
    } else {
      this.misses++;
      this.items.forEach((i) => ((i.state = 'bounce'), (i.side = i.lane === 0 ? -1 : i.lane === 2 ? 1 : this.rng() > 0.5 ? 1 : -1), (i.t = 0)));
      this.ctx.sfx('boing');
      if (!(await this.wait(500, token))) return;
      void this.wave(true);
    }
  }

  // ------------------------------------------------------------- modes

  async enter(first: boolean): Promise<void> {
    this.mode = 'lane';
    this.setCamera({ pos: new Vector3(0, 12, -22), target: new Vector3(0, 0, 10) });
    this.flyTo(SHOT, 1.6);
    void this.startGame('lane', first);
  }

  setMode(mode: string): void {
    super.setMode(mode === 'menu' ? 'menu' : 'lane');
  }

  protected clearGame(): void {
    this.rolling = false;
    this.clearItems();
  }

  async startGame(game: GameId, first = false): Promise<void> {
    if (game !== 'lane') return;
    this.setMode('lane');
    this.busy = false;
    const token = this.roundToken;
    this.q = 0;
    this.firstTry = 0;
    this.misses = 0;
    this.caught = 0;
    const done = this.ctx.roundsDone('lane');
    this.speed = laneSpeed(done);
    this.round = buildRound(done, {}, 5, this.rng);
    this.lane = 1;
    this.buddy.home.x = LANES[1];
    if (!(await this.wait(700, token))) return;
    await this.ctx.say(first || done === 0 ? ['lane_intro', 'lane_hint'] : 'lane_intro', 0.3);
    if (token === this.roundToken) void this.wave();
  }

  private finish(): void {
    this.rolling = false;
    const stars = starsFor(this.firstTry, this.round.length);
    this.ctx.sfx('celebrate');
    this.stage.particles.confetti(new Vector3(0, 3, 6));
    this.buddy.anim.play('celebrate', 2);
    this.ctx.roundDone('lane', stars);
  }

  repeatPrompt(): void {
    const r = this.round[this.q];
    if (r) void this.ctx.say(['lane_prompt', voiceKeys.name(r.target)], 0.12);
  }

  // ------------------------------------------------------------- input

  protected onDown(x: number, y: number): void {
    this.downX = x;
    this.downY = y;
  }

  protected onUp(x: number, y: number, drag: boolean): void {
    if (!drag || this.mode !== 'lane') return;
    const dx = x - this.downX;
    if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(y - this.downY)) this.steer(this.lane + (dx > 0 ? 1 : -1));
  }

  protected onTap(x: number, y: number): void {
    if (this.mode !== 'lane') return;
    const meta = this.pick(x, y)?.pickedMesh?.metadata;
    if (meta?.item) {
      const it = this.items.find((i) => i.letter === meta.item && i.state === 'roll');
      if (it) return this.steer(it.lane);
    }
    if (meta?.actor === 'buddy') {
      this.buddy.anim.play('hop');
      this.ctx.sfx('boing');
      return;
    }
    // Otherwise steer towards the lane under the finger.
    const ray = this.scene.createPickingRay(x, y, null, this.stage.camera);
    const d = ray.intersectsPlane(this.ground);
    if (d === null) return;
    const wx = ray.origin.x + ray.direction.x * d;
    const near = LANES.map((lx, i) => [Math.abs(lx - wx), i]).sort((a, b) => a[0] - b[0])[0][1];
    this.steer(near);
  }

  // ------------------------------------------------------------- frame

  protected update(dt: number): void {
    const t = this.time;
    const flow = this.mode === 'lane' ? this.speed : 0;
    (this.road.diffuseTexture as DynamicTexture).vOffset -= (flow * dt) / (120 / 14);
    for (const c of this.chunks) {
      c.z -= flow * dt;
      if (c.z < -14) c.z += 70;
      c.node.position.z = c.z;
    }
    for (const it of this.items) {
      it.t += dt;
      const p = it.node.position;
      if (it.state === 'roll') {
        if (this.rolling) p.z -= this.speed * dt;
        p.y = 1.1 + Math.abs(Math.sin(t * 3 + it.lane)) * 0.35;
        it.box.rotation.y = Math.sin(t * 1.5 + it.lane) * 0.3;
      } else if (it.state === 'caught') {
        const k = this.k(it.t, 0.5);
        p.y = 1.1 + k * 2.4;
        it.node.scaling.setAll(Math.max(0.01, 1 - k));
        it.box.rotation.y += dt * 12;
        if (k >= 1) it.state = 'gone';
      } else if (it.state === 'bounce') {
        p.x += it.side * dt * 6;
        p.y = 1.1 + Math.sin(this.k(it.t, 0.7) * Math.PI) * 1.4;
        p.z -= this.speed * dt * 0.6;
        it.box.rotation.z += it.side * dt * 6;
        if (it.t > 0.8) it.state = 'gone';
      }
      it.node.setEnabled(it.state !== 'gone');
    }
    if (this.rolling && this.items.length && this.items.every((i) => i.state !== 'roll' || i.node.position.z <= CATCH_Z)) void this.resolve();
  }

  // ------------------------------------------------------------- tests

  debug(): { mode: string; target: string | null; q: number; lane: number; caught: number; rolling: boolean; items: { id: string; lane: number; z: number; x: number; y: number }[] } {
    const items = this.items.filter((i) => i.state === 'roll').map((i) => ({ id: i.letter, lane: i.lane, z: i.node.position.z, ...projectToScreen(this.scene, i.node.position) }));
    return { mode: this.mode, target: this.round[this.q]?.target ?? null, q: this.q, lane: this.lane, caught: this.caught, rolling: this.rolling, items };
  }
}
