/**
 * Animal Safari: Tumbo the elephant's savanna, with three games.
 *  - Animal Friends (hello): tap any animal to hear its name and call;
 *    every animal met becomes a collectible friend.
 *  - Who Says That? (sounds): hear a call, tap the animal that made it.
 *  - Peek-a-boo (hide): an animal hides behind a bush; find it.
 * Wrong taps get a gentle rustle and a spoken hint; nothing is ever lost.
 */
import type { HeroId } from '../../core/types';
import { Color3, Mesh, TransformNode, Vector3 } from '../../engine/babylon';
import type { EngineHost } from '../../engine/EngineHost';
import { animalSoundUrl, ANIMAL_IDS, type AnimalId } from '../audio/worldLines';
import { projectToScreen } from '../hub/HubScene';
import type { GameId } from '../store/progress';
import { BaseWorld, shuffle, starsFor, type Actor, type CamShot, type WorldHost } from '../worlds/BaseWorld';
import { buildCreature } from '../worlds/creatures';
import { flower, islandGround, pickProxy, PropBatch, rock } from '../worlds/kit';

const HELLO_C = new Vector3(-10, 0, 4);
const SOUNDS_C = new Vector3(0, 0, 10);
const HIDE_C = new Vector3(10, 0, 3.5);

const SHOTS: Record<string, CamShot> = {
  menu: { pos: new Vector3(0, 9.5, -19), target: new Vector3(0, 1.6, 4) },
  hello: { pos: new Vector3(-10, 6.2, -5.4), target: new Vector3(-10, 1.3, 4.4) },
  sounds: { pos: new Vector3(0, 5.2, 0.6), target: new Vector3(0, 1.6, 10) },
  hide: { pos: new Vector3(10, 5.6, -5.2), target: new Vector3(10, 1.1, 3.8) },
};

/** Animal scale so the giraffe stays tall and the frog stays small. */
const SIZE: Record<AnimalId, number> = { lion: 1.1, elephant: 1.25, giraffe: 1.15, zebra: 1.05, monkey: 0.95, hippo: 1.15, parrot: 0.85, frog: 0.8 };

interface Animal {
  id: AnimalId;
  actor: Actor;
  next: number;
}

interface Bush {
  node: TransformNode;
  rustle: number;
  hint: number;
  hides: AnimalId | null;
  open: number;
}

/** Choices for one "Who says that?" question (2 early on, then 3). */
export function soundsQuestion(roundsDone: number, r: () => number, target: AnimalId): AnimalId[] {
  const n = roundsDone < 1 ? 2 : 3;
  return shuffle([target, ...shuffle(ANIMAL_IDS.filter((a) => a !== target), r).slice(0, n - 1)], r);
}

export class SafariWorld extends BaseWorld {
  private tumbo!: Actor;
  private animals: Animal[] = [];
  private stationProxies: Mesh[] = [];
  private choices: Animal[] = [];
  private bushes: Bush[] = [];
  private hider: Animal | null = null;
  private queue: AnimalId[] = [];
  private q = 0;
  private firstTry = 0;
  private misses = 0;
  private target: AnimalId | null = null;
  private grass: { node: TransformNode; phase: number }[] = [];
  private birds: { node: TransformNode; phase: number }[] = [];
  private waterRipple: Mesh | null = null;
  protected buddySpots: Record<string, Vector3> = {
    menu: new Vector3(2.4, 0, -1.4),
    hello: new Vector3(-14.4, 0, 1.6),
    sounds: new Vector3(-3.8, 0, 6.4),
    hide: new Vector3(6.2, 0, 0.6),
  };

  constructor(host: EngineHost, ctx: WorldHost, buddy: HeroId) {
    super(host, ctx, buddy, 'safari', '#8ED6FF');
    this.scene.fogColor = Color3.FromHexString('#FFF1D6');
    this.buildWorld();
    this.buildCast(buddy);
    this.stage.mats.freezeAll();
    this.setCamera(SHOTS.menu);
  }

  protected shot(mode: string): CamShot {
    return SHOTS[mode] ?? SHOTS.menu;
  }

  protected talker(): Actor | null {
    return this.tumbo;
  }

  // ------------------------------------------------------------- scenery

  private acacia(b: PropBatch, x: number, z: number, s: number): void {
    b.cyl('#8A5A3A', x, 1.4 * s, z, 0.22 * s, 0.38 * s, 2.8 * s, 8);
    const branch = b.cyl('#8A5A3A', x + 0.5 * s, 2.6 * s, z, 0.12 * s, 0.18 * s, 1.2 * s, 6);
    branch.rotation.z = -0.7;
    b.ball('#6DBB4C', x, 3.2 * s, z, 4.2 * s, 0.9 * s, 3.2 * s, 14);
    b.ball('#7FCB5A', x + 0.6 * s, 3.5 * s, z - 0.2 * s, 2.6 * s, 0.6 * s, 2.2 * s, 12);
  }

  private buildWorld(): void {
    const { scene, mats } = this.stage;
    islandGround(scene, mats, 30, { grass: '#E8D27A', grass2: '#C9DB6A' });
    const b = new PropBatch(scene);
    // Distant mesas and a soft mountain.
    b.ball('#E8A86B', -22, -2, 28, 24, 12, 12, 18);
    b.ball('#F2BE85', 2, -3, 32, 34, 13, 14, 20);
    b.ball('#D99560', 24, -2, 24, 22, 11, 12, 18);
    b.cyl('#E0A06A', -14, 2, 24, 8, 9, 4, 18);
    // Waterhole.
    b.cyl('#BDE9FF', -2.5, 0.04, 2.2, 5.6, 6, 0.06, 30);
    b.cyl('#5EC8F2', -2.5, 0.06, 2.2, 4.8, 4.8, 0.06, 30);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      b.ball('#B8B2C8', -2.5 + Math.cos(a) * 2.9, 0.1, 2.2 + Math.sin(a) * 2.9, 0.7, 0.3, 0.5, 8);
    }
    // The sound stage: a wooden deck with three podiums and bunting.
    b.box('#C48A50', SOUNDS_C.x, 0.2, SOUNDS_C.z, 10, 0.4, 4);
    b.box('#D9A066', SOUNDS_C.x, 0.42, SOUNDS_C.z, 9.6, 0.06, 3.6);
    for (const x of [-6, 6]) b.cyl('#8A5A3A', SOUNDS_C.x + x * 0.82, 2, SOUNDS_C.z + 1.6, 0.3, 0.3, 4, 8);
    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      const flag = b.cyl(['#FF5D73', '#FFD23F', '#2EC27E', '#3A86FF', '#FF9F1C'][i % 5], SOUNDS_C.x - 4.9 + t * 9.8, 3.8 - Math.sin(t * Math.PI) * 0.5, SOUNDS_C.z + 1.6, 0, 0.5, 0.45, 3);
      flag.rotation.z = Math.PI;
    }
    // Hello meadow: a ring of flat stones the animals stand on.
    ANIMAL_IDS.forEach((_, i) => {
      const p = this.helloSpot(i);
      b.cyl('#F3E6C8', p.x, 0.06, p.z, 1.6, 1.7, 0.12, 14);
    });
    // Scenery.
    const trees: [number, number, number][] = [[-20, 9, 1.2], [-17, 14, 1], [-23, -1, 0.9], [19, 11, 1.2], [22, 1, 1], [15, 15, 0.9], [-6, 17, 1.1], [8, 18, 1], [-15, -8, 0.8]];
    trees.forEach(([x, z, s]) => this.acacia(b, x, z, s));
    for (let i = 0; i < 34; i++) {
      const a = i * 2.39996;
      const r = 7 + (i % 9) * 2.2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r * 0.8 + 2;
      if (Math.hypot(x - HELLO_C.x, z - HELLO_C.z) < 6.5 || Math.hypot(x - HIDE_C.x, z - HIDE_C.z) < 5.5 || Math.hypot(x - SOUNDS_C.x, z - SOUNDS_C.z) < 6) continue;
      if (Math.hypot(x + 2.5, z - 2.2) < 3.6) continue;
      if (i % 4 === 0) rock(b, x, z, 0.8);
      else flower(b, x, z, i, 1.2);
    }
    b.merge('savanna', mats);
    // Swaying tall-grass tufts.
    for (let i = 0; i < 18; i++) {
      const a = i * 1.71;
      const r = 9 + (i % 6) * 2.6;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r * 0.7 + 3;
      if (Math.hypot(x - HELLO_C.x, z - HELLO_C.z) < 6.5 || Math.hypot(x - HIDE_C.x, z - HIDE_C.z) < 5 || Math.hypot(x - SOUNDS_C.x, z - SOUNDS_C.z) < 6) continue;
      const node = new TransformNode(`grass${i}`, scene);
      node.position.set(x, 0, z);
      const gb = new PropBatch(scene);
      for (let k = 0; k < 5; k++) {
        const blade = gb.cyl(k % 2 ? '#B9C95A' : '#D8C86A', (k - 2) * 0.12, 0.5, 0, 0, 0.12, 1.1 + (k % 3) * 0.3, 4);
        blade.rotation.z = (k - 2) * 0.16;
      }
      gb.merge(`grassMesh${i}`, mats, { ao: false, parent: node });
      this.grass.push({ node, phase: i * 0.7 });
    }
    // Birds glide high above.
    for (let i = 0; i < 3; i++) {
      const node = new TransformNode(`bird${i}`, scene);
      const bb = new PropBatch(scene);
      bb.ball('#2A1E3B', -0.35, 0, 0, 0.7, 0.06, 0.22, 6).rotation.z = 0.3;
      bb.ball('#2A1E3B', 0.35, 0, 0, 0.7, 0.06, 0.22, 6).rotation.z = -0.3;
      bb.merge(`birdMesh${i}`, mats, { ao: false, parent: node, emissive: 0.3 });
      this.birds.push({ node, phase: i * 2.1 });
    }
    // Water ripple ring.
    const rb = new PropBatch(scene);
    rb.torus('#E6F7FF', 0, 0, 0, 2, 0.06, 28);
    this.waterRipple = rb.merge('ripple', mats, { ao: false, emissive: 0.6 });
    if (this.waterRipple) this.waterRipple.position.set(-2.5, 0.1, 2.2);
    // Bushes for peek-a-boo.
    for (let i = 0; i < 4; i++) {
      const node = new TransformNode(`bush${i}`, scene);
      node.position.set(HIDE_C.x - 4.2 + i * 2.8, 0, HIDE_C.z + (i % 2) * 1.2);
      const bb = new PropBatch(scene);
      bb.ball('#4DB860', 0, 0.9, 0, 2.4, 1.9, 1.8, 14);
      bb.ball('#5CCB6B', 0.7, 0.8, -0.3, 1.5, 1.4, 1.3, 12);
      bb.ball('#5CCB6B', -0.7, 0.75, -0.2, 1.5, 1.3, 1.3, 12);
      bb.ball('#7AD86F', 0, 1.6, -0.2, 1.3, 1, 1.1, 12);
      for (let k = 0; k < 4; k++) bb.ball(['#FF5D73', '#FFD23F', '#FFFFFF', '#FF9CBC'][k], Math.cos(k * 1.7) * 0.9, 1 + (k % 2) * 0.6, -0.75, 0.2);
      bb.merge(`bushMesh${i}`, mats, { parent: node });
      const proxy = pickProxy(scene, `bushPick${i}`, 2.8, node, 1);
      proxy.metadata = { bush: i };
      this.bushes.push({ node, rustle: 0, hint: 0, hides: null, open: 0 });
    }
    // Big station targets for the menu.
    const stations: [GameId, Vector3, number][] = [
      ['hello', HELLO_C.add(new Vector3(0, 1.4, 0)), 9],
      ['sounds', SOUNDS_C.add(new Vector3(0, 2, 0)), 8],
      ['hide', HIDE_C.add(new Vector3(0, 1.2, 0.5)), 8],
    ];
    for (const [id, p, d] of stations) {
      const node = new TransformNode(`station_${id}`, scene);
      node.position.copyFrom(p);
      const proxy = pickProxy(scene, `stationPick_${id}`, d, node);
      proxy.metadata = { station: id };
      this.stationProxies.push(proxy);
    }
    this.addClouds(5, 14);
  }

  private helloSpot(i: number): Vector3 {
    const a = Math.PI * (0.12 + (i / (ANIMAL_IDS.length - 1)) * 0.76);
    const row = i % 2;
    const r = 4.4 + row * 1.6;
    return new Vector3(HELLO_C.x - Math.cos(a) * r, 0.12, HELLO_C.z + Math.sin(a) * r * 0.55 - 0.6 + row * 0.4);
  }

  private buildCast(buddy: HeroId): void {
    const { scene, mats, low } = this.stage;
    const tumbo = buildCreature(scene, mats, 'elephant', !low, 1.35);
    this.tumbo = this.actor(tumbo, -2.5, 0, 6.2);
    const tp = pickProxy(scene, 'pickTumbo', 2.8, tumbo.root, 1.1);
    tp.metadata = { actor: 'tumbo' };
    ANIMAL_IDS.forEach((id, i) => {
      const rig = buildCreature(scene, mats, id, !low, SIZE[id]);
      const p = this.helloSpot(i);
      const actor = this.actor(rig, p.x, p.y, p.z);
      const proxy = pickProxy(scene, `animalPick_${id}`, 2.2, rig.root, 0.9);
      proxy.metadata = { animal: id };
      this.animals.push({ id, actor, next: 2 + i * 0.9 });
    });
    this.setBuddy(buddy);
  }

  // ------------------------------------------------------------- Animal Friends

  private async greet(a: Animal): Promise<void> {
    a.actor.anim.play(a.id === 'parrot' || a.id === 'frog' || a.id === 'monkey' ? 'hop' : 'celebrate', 1.2);
    this.ctx.sfx('chime');
    this.stage.particles.burst('sparkle', a.actor.rig.root.position.add(new Vector3(0, 2, -0.4)), 14, '#FFFFFF', '#FFD23F');
    const fresh = this.ctx.animalMet(a.id);
    void this.ctx.effect(animalSoundUrl(a.id));
    await new Promise((r) => setTimeout(r, 650));
    await this.ctx.say(fresh ? [`animal_${a.id}`, 'animal_new'] : `animal_${a.id}`, 0.25);
    if (fresh && ANIMAL_IDS.every((id) => this.ctx.hasMet(id))) {
      this.stage.particles.confetti(HELLO_C.add(new Vector3(0, 2, 0)));
      this.ctx.sfx('celebrate');
      await this.ctx.say('all_animals');
    }
  }

  // ------------------------------------------------------------- Who Says That?

  private disposeChoices(): void {
    this.choices.forEach((c) => {
      this.actors = this.actors.filter((a) => a !== c.actor);
      c.actor.rig.root.dispose();
    });
    this.choices = [];
  }

  private async soundsQuestionStart(): Promise<void> {
    const token = this.roundToken;
    this.disposeChoices();
    this.misses = 0;
    const target = this.queue[this.q];
    this.target = target;
    const ids = soundsQuestion(this.ctx.roundsDone('sounds'), this.rng, target);
    const xs = ids.length === 2 ? [-1.8, 1.8] : [-3.2, 0, 3.2];
    ids.forEach((id, i) => {
      const rig = buildCreature(this.scene, this.stage.mats, id, !this.stage.low, SIZE[id] * 1.1);
      const actor = this.actor(rig, SOUNDS_C.x + xs[i], 0.45, SOUNDS_C.z - 0.2);
      rig.root.scaling.setAll(0.01);
      const proxy = pickProxy(this.scene, `choicePick_${id}`, 2.6, rig.root, 1);
      proxy.metadata = { choice: id };
      this.choices.push({ id, actor, next: 99 });
    });
    this.ctx.sfx('whoosh');
    if (!(await this.wait(800, token))) return;
    // Children may answer while the prompt is still playing.
    this.busy = false;
    await this.ctx.say('sounds_prompt');
    if (token !== this.roundToken || this.target !== target) return;
    await this.ctx.effect(animalSoundUrl(target));
  }

  private async tapChoice(c: Animal): Promise<void> {
    if (this.busy) return;
    const token = this.roundToken;
    if (c.id === this.target) {
      this.busy = true;
      if (this.misses === 0) this.firstTry++;
      c.actor.anim.play('celebrate', 1.4);
      this.buddy.anim.play('celebrate', 1.2);
      this.ctx.sfx('chime');
      this.stage.particles.burst('confetti', c.actor.rig.root.position.add(new Vector3(0, 2, -0.4)), 30, '#FFD23F', '#FF5D73');
      this.ctx.animalMet(c.id);
      void this.ctx.effect(animalSoundUrl(c.id));
      if (!(await this.wait(700, token))) return;
      await this.ctx.say(`animal_${c.id}`);
      if (token !== this.roundToken) return;
      await this.ctx.praise();
      if (token !== this.roundToken) return;
      this.q++;
      if (this.q >= this.queue.length) return this.finish('sounds');
      void this.soundsQuestionStart();
    } else {
      this.misses++;
      c.actor.anim.play('hop');
      this.ctx.sfx('soft');
      void this.ctx.effect(animalSoundUrl(c.id));
      if (!(await this.wait(900, token))) return;
      await this.ctx.say(`animal_${c.id}`);
      if (token !== this.roundToken) return;
      // Let's listen again together.
      await this.ctx.say('try_again');
      if (token !== this.roundToken) return;
      if (this.misses >= 2) {
        const t = this.choices.find((x) => x.id === this.target);
        t?.actor.anim.play('wave', 2);
      }
      await this.ctx.effect(animalSoundUrl(this.target!));
    }
  }

  // ------------------------------------------------------------- Peek-a-boo

  private async hideQuestion(): Promise<void> {
    const token = this.roundToken;
    if (this.hider) {
      this.actors = this.actors.filter((a) => a !== this.hider!.actor);
      this.hider.actor.rig.root.dispose();
      this.hider = null;
    }
    this.misses = 0;
    const id = this.queue[this.q];
    this.target = id;
    const bi = Math.floor(this.rng() * this.bushes.length);
    this.bushes.forEach((b, i) => {
      b.hides = i === bi ? id : null;
      b.open = 0;
      b.hint = 0;
    });
    const bush = this.bushes[bi];
    const rig = buildCreature(this.scene, this.stage.mats, id, !this.stage.low, SIZE[id]);
    const at = bush.node.position.add(new Vector3(0, -1.6, 0.7));
    const actor = this.actor(rig, at.x, at.y, at.z);
    this.hider = { id, actor, next: 99 };
    if (!(await this.wait(600, token))) return;
    this.busy = false;
    void this.ctx.say(['hide_prompt', `animal_${id}`], 0.12);
  }

  private async tapBush(i: number): Promise<void> {
    if (this.busy || !this.hider) return;
    const token = this.roundToken;
    const b = this.bushes[i];
    b.rustle = 1;
    this.ctx.sfx('soft');
    if (b.hides) {
      this.busy = true;
      if (this.misses === 0) this.firstTry++;
      b.open = 1;
      const h = this.hider;
      h.actor.home.set(b.node.position.x, 0, b.node.position.z - 1.6);
      h.actor.rig.root.position.set(b.node.position.x, 0, b.node.position.z - 0.4);
      h.actor.anim.play('celebrate', 1.6);
      this.ctx.sfx('boing');
      this.stage.particles.burst('confetti', b.node.position.add(new Vector3(0, 2.2, -1)), 32, '#FFD23F', '#2EC27E');
      this.ctx.animalMet(h.id);
      void this.ctx.effect(animalSoundUrl(h.id));
      await this.ctx.say(['peek_found', `animal_${h.id}`], 0.2);
      if (token !== this.roundToken) return;
      await this.ctx.praise();
      if (token !== this.roundToken) return;
      this.q++;
      if (this.q >= this.queue.length) return this.finish('hide');
      void this.hideQuestion();
    } else {
      this.misses++;
      if (this.misses >= 2) {
        const hb = this.bushes.find((x) => x.hides);
        if (hb) hb.hint = 4;
      }
      await this.ctx.say('try_again');
      if (token === this.roundToken) void this.ctx.say(['hide_prompt', `animal_${this.target}`], 0.12);
    }
  }

  // ------------------------------------------------------------- modes

  async enter(first: boolean): Promise<void> {
    this.setMode('menu');
    this.setCamera({ pos: new Vector3(0, 22, -38), target: new Vector3(0, 0, 6) });
    this.flyTo(SHOTS.menu, 2.2);
    this.tumbo.anim.play('wave', 1.6);
    this.buddy.anim.play('hop');
    await new Promise((r) => setTimeout(r, 900));
    void this.ctx.effect(animalSoundUrl('elephant'));
    await this.ctx.say(first ? ['safari_intro', 'safari_menu'] : ['safari_menu'], 0.3);
  }

  setMode(mode: string): void {
    super.setMode(mode);
    this.stationProxies.forEach((p) => (p.isPickable = mode === 'menu'));
    this.tumbo.home.copyFrom(mode === 'hello' ? new Vector3(-6.2, 0, 1.2) : mode === 'sounds' ? new Vector3(4.4, 0, 6.6) : mode === 'hide' ? new Vector3(14.6, 0, 0.8) : new Vector3(-2.5, 0, 6.2));
  }

  protected clearGame(): void {
    this.disposeChoices();
    if (this.hider) {
      this.actors = this.actors.filter((a) => a !== this.hider!.actor);
      this.hider.actor.rig.root.dispose();
      this.hider = null;
    }
    this.bushes.forEach((b) => {
      b.hides = null;
      b.hint = 0;
      b.open = 0;
    });
    this.target = null;
  }

  async startGame(game: GameId): Promise<void> {
    if (game !== 'hello' && game !== 'sounds' && game !== 'hide') return;
    this.setMode(game);
    this.busy = true;
    const token = this.roundToken;
    this.q = 0;
    this.firstTry = 0;
    if (!(await this.wait(1000, token))) return;
    if (game === 'hello') {
      this.busy = false;
      await this.ctx.say('hello_intro');
    } else if (game === 'sounds') {
      this.queue = shuffle(ANIMAL_IDS, this.rng).slice(0, 5);
      await this.ctx.say('sounds_intro');
      if (token === this.roundToken) void this.soundsQuestionStart();
    } else {
      this.queue = shuffle(ANIMAL_IDS, this.rng).slice(0, 4);
      await this.ctx.say('hide_intro');
      if (token === this.roundToken) void this.hideQuestion();
    }
  }

  private finish(game: GameId): void {
    const stars = starsFor(this.firstTry, this.queue.length);
    this.ctx.sfx('celebrate');
    this.stage.particles.confetti(this.shot(game).target.add(new Vector3(0, 1.5, -1)));
    this.buddy.anim.play('celebrate', 2);
    this.tumbo.anim.play('celebrate', 2);
    this.ctx.roundDone(game, stars);
  }

  repeatPrompt(): void {
    if (this.mode === 'menu') void this.ctx.say('safari_menu');
    else if (this.mode === 'hello') void this.ctx.say('hello_intro');
    else if (this.mode === 'sounds' && this.target) void this.ctx.say('sounds_prompt').then(() => this.ctx.effect(animalSoundUrl(this.target!)));
    else if (this.mode === 'hide' && this.target) void this.ctx.say(['hide_prompt', `animal_${this.target}`], 0.12);
  }

  // ------------------------------------------------------------- input

  protected onTap(x: number, y: number): void {
    if (this.cam) return;
    // Meadow animals win over Tumbo and the buddy standing near them, and
    // when animals overlap the one whose body is nearest the finger wins.
    const animalMeta = this.mode === 'hello' ? this.nearestAnimal(x, y) : null;
    const meta = animalMeta ?? ((this.pick(x, y)?.pickedMesh as Mesh | undefined)?.metadata);
    if (!meta) return;
    if (meta.station && this.mode === 'menu') {
      this.ctx.sfx('whoosh');
      void this.startGame(meta.station as GameId);
    } else if (meta.animal && (this.mode === 'hello' || this.mode === 'menu')) {
      void this.greet(this.animals.find((a) => a.id === meta.animal)!);
    } else if (meta.choice && this.mode === 'sounds') {
      const c = this.choices.find((a) => a.id === meta.choice);
      if (c) void this.tapChoice(c);
    } else if (meta.bush !== undefined && this.mode === 'hide') {
      void this.tapBush(meta.bush as number);
    } else if (meta.actor === 'tumbo') {
      this.tumbo.anim.play(Math.random() > 0.5 ? 'wave' : 'celebrate', 1.3);
      void this.ctx.effect(animalSoundUrl('elephant'));
      this.stage.particles.burst('splash', this.tumbo.rig.root.position.add(new Vector3(0, 2.4, -0.8)), 18, '#FFFFFF', '#7FD8FF');
      if (this.mode === 'menu') void this.ctx.say('tumbo_hello');
    } else if (meta.actor === 'buddy') {
      this.buddy.anim.play(Math.random() > 0.5 ? 'wave' : 'celebrate', 1.3);
      this.ctx.sfx('boing');
    }
  }

  private nearestAnimal(x: number, y: number): { animal: AnimalId } | null {
    const hits = this.scene.multiPick(x, y, (mm) => mm.isPickable && mm.isEnabled() && !!mm.metadata?.animal) ?? [];
    let best: { animal: AnimalId } | null = null;
    let bestD = Infinity;
    for (const h of hits) {
      const m = h.pickedMesh;
      if (!m) continue;
      const c = projectToScreen(this.scene, m.getAbsolutePosition());
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < bestD) {
        bestD = d;
        best = m.metadata as { animal: AnimalId };
      }
    }
    return best;
  }

  // ------------------------------------------------------------- frame

  protected update(dt: number): void {
    const t = this.time;
    // Animals in the meadow do little things on their own.
    for (const a of this.animals) {
      a.next -= dt;
      if (a.next <= 0) {
        a.next = 4 + this.rng() * 6;
        a.actor.anim.play(this.rng() > 0.5 ? 'hop' : 'wave', 1);
      }
    }
    // Sound-game animals pop up onto the stage.
    for (const c of this.choices) {
      const s = c.actor.rig.root.scaling.x;
      if (s < 1) c.actor.rig.root.scaling.setAll(Math.min(1, s + dt * 2.6));
    }
    // Bushes rustle, glow as a hint, and the hidden animal peeks now and then.
    for (const b of this.bushes) {
      b.rustle = Math.max(0, b.rustle - dt * 1.6);
      b.hint = Math.max(0, b.hint - dt);
      const peek = b.hides && !b.open ? Math.max(0, Math.sin(t * 1.3)) * 0.06 : 0;
      b.node.rotation.z = Math.sin(t * 24) * b.rustle * 0.08 + Math.sin(t * 9) * peek;
      b.node.scaling.setAll(1 + (b.hint > 0 ? Math.abs(Math.sin(t * 6)) * 0.1 : 0));
    }
    if (this.hider && this.bushes.some((b) => b.hides && !b.open)) {
      // Ears peek over the top of the bush every few seconds.
      const b = this.bushes.find((x) => x.hides)!;
      const up = Math.max(0, Math.sin(t * 1.1)) ** 3;
      this.hider.actor.home.set(b.node.position.x, -1.6 + up * 0.9, b.node.position.z + 0.7);
      this.hider.actor.rig.root.position.y = this.hider.actor.home.y;
    }
    for (const g of this.grass) g.node.rotation.z = Math.sin(t * 1.4 + g.phase) * 0.08;
    this.birds.forEach((bd, i) => {
      const a = t * 0.12 + bd.phase;
      bd.node.position.set(Math.cos(a) * (22 + i * 3), 14 + i * 1.5 + Math.sin(t + i) * 0.4, 10 + Math.sin(a) * 12);
      bd.node.rotation.y = -a;
      bd.node.scaling.y = 0.6 + Math.abs(Math.sin(t * 5 + i)) * 0.6;
    });
    if (this.waterRipple) {
      const k = (t * 0.4) % 1;
      this.waterRipple.scaling.setAll(0.4 + k * 1.6);
      this.waterRipple.visibility = 1 - k;
    }
  }

  // ------------------------------------------------------------- tests

  debug(): { mode: string; target: string | null; q: number; items: { id: string; x: number; y: number }[] } {
    const items: { id: string; x: number; y: number }[] = [];
    if (this.mode === 'menu') this.stationProxies.forEach((p) => items.push({ id: p.metadata.station, ...projectToScreen(this.scene, p.getAbsolutePosition()) }));
    if (this.mode === 'hello' || this.mode === 'menu') this.animals.forEach((a) => items.push({ id: a.id, ...projectToScreen(this.scene, a.actor.rig.root.position.add(new Vector3(0, 0.9, 0))) }));
    if (this.mode === 'sounds') this.choices.forEach((c) => items.push({ id: `pick_${c.id}`, ...projectToScreen(this.scene, c.actor.rig.root.position.add(new Vector3(0, 1, 0))) }));
    if (this.mode === 'hide') this.bushes.forEach((b, i) => items.push({ id: `bush${i}${b.hides ? '_hider' : ''}`, ...projectToScreen(this.scene, b.node.position.add(new Vector3(0, 1, 0))) }));
    return { mode: this.mode, target: this.target, q: this.q, items };
  }
}
