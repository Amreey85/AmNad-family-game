/**
 * ABC Adventure: the Alphabet Meadow, a 3D world with three activity areas.
 *  - Letter Garden: 26 letter blocks to tap, hear and collect (free exploration).
 *  - Balloon Hunt: listen, then pop the balloon with the right letter.
 *  - Bun-Bun's Picnic: drag (or tap) the picture that starts with the letter.
 * Mistakes are met with a gentle "let's try together" and a hint, never a penalty.
 */
import { RigAnimator } from '../../animations/RigAnimator';
import type { Sfx } from '../../audio/AudioManager';
import { HEROES } from '../../characters/heroes';
import { buildCritter, buildHero, type Rig } from '../../characters/models';
import type { HeroId } from '../../core/types';
import {
  Color3,
  CreateBox,
  CreateCylinder,
  CreatePlane,
  CreateSphere,
  CreateTorus,
  DynamicTexture,
  Mesh,
  Plane,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '../../engine/babylon';
import type { EngineHost } from '../../engine/EngineHost';
import { createStarMesh } from '../../engine/shapes';
import { clamp, damp, easeInOut, easeOutBack } from '../../utilities/math';
import { projectToScreen } from '../hub/HubScene';
import { CanvasPointer } from '../ui/Pointer';
import { bush, cloud, flower, glyphTexture, islandGround, mushroom, pickProxy, pine, PropBatch, rock, texturedMaterial, tree } from '../worlds/kit';
import { castShadows, createStage, type WorldStage } from '../worlds/stage';
import { buildRound, LETTERS, letterInfo, rng, starsForRound, voiceKeys, type ChoiceRound } from './letters';
import { drawPicture } from './pictures';
import type { GameId } from '../store/progress';

export type AbcGame = 'garden' | 'hunt' | 'picnic';
export type AbcMode = 'menu' | AbcGame;

export interface AbcHost {
  say(keys: string | string[], gap?: number): Promise<void>;
  sfx(s: Sfx): void;
  praise(): Promise<void>;
  /** Record a letter discovery; returns true if it is new (a new sticker). */
  letterFound(letter: string): boolean;
  isFound(letter: string): boolean;
  correct(letter: string): void;
  roundsDone(game: GameId): number;
  mastery(): Record<string, number>;
  roundDone(game: GameId, stars: number): void;
  showLetterCard(letter: string): void;
  onModeChange(mode: AbcMode): void;
}

interface CamShot {
  pos: Vector3;
  target: Vector3;
}

const SHOTS: Record<AbcMode, CamShot> = {
  menu: { pos: new Vector3(0, 9.5, -19), target: new Vector3(0, 1.4, 3) },
  garden: { pos: new Vector3(-11, 5.6, -7.2), target: new Vector3(-11, 1.5, 4.6) },
  hunt: { pos: new Vector3(0, 4.2, -1.5), target: new Vector3(0, 4.4, 10) },
  picnic: { pos: new Vector3(11, 5.2, -4.8), target: new Vector3(11, 1.1, 3.6) },
};

const GARDEN_CENTRE = new Vector3(-11, 0, 4);
const HUNT_CENTRE = new Vector3(0, 0, 10);
const PICNIC_CENTRE = new Vector3(11, 0, 3);
const BALLOON_COLOURS = ['#FF5D73', '#3A86FF', '#FFC233', '#2EC27E', '#9B5DE5', '#FF9F1C'];

interface Actor {
  rig: Rig;
  anim: RigAnimator;
  talk: number;
  home: Vector3;
}

interface Block {
  letter: string;
  mesh: Mesh;
  base: Vector3;
  hop: number;
  star: Mesh | null;
}

interface Balloon {
  letter: string;
  root: TransformNode;
  body: Mesh;
  x: number;
  y: number;
  phase: number;
  state: 'rise' | 'float' | 'pop' | 'gone';
  t: number;
  hint: number;
  wobble: number;
}

interface Card {
  word: string;
  letter: string;
  root: TransformNode;
  home: Vector3;
  state: 'idle' | 'drag' | 'return' | 'eaten';
  t: number;
  wobble: number;
  hint: number;
}

export class AbcWorld {
  readonly stage: WorldStage;
  get scene(): Scene {
    return this.stage.scene;
  }
  mode: AbcMode = 'menu';
  private time = 0;
  private hoot!: Actor;
  private bun!: Actor;
  private duck!: Actor;
  private buddy!: Actor;
  private buddyId: HeroId;
  private blocks: Block[] = [];
  private balloons: Balloon[] = [];
  private cards: Card[] = [];
  private basket!: TransformNode;
  private cam: { from: CamShot; to: CamShot; t: number; dur: number } | null = null;
  private pointer: CanvasPointer;
  private dragCard: Card | null = null;
  private dragPlane = Plane.FromPositionAndNormal(new Vector3(0, 1.1, 0), new Vector3(0, 1, 0));
  private clouds: { m: Mesh; speed: number; x: number; y: number; z: number }[] = [];
  private butterflies: { node: TransformNode; phase: number; r: number; c: Vector3 }[] = [];
  private stationProxies: Mesh[] = [];
  private round: ChoiceRound[] = [];
  private q = 0;
  private misses = 0;
  private firstTry = 0;
  private busy = false;
  private roundToken = 0;
  private rand = rng(Date.now() % 100000);
  private letterTex = new Map<string, DynamicTexture>();
  private pictureMats = new Map<string, StandardMaterial>();
  enabled = true;

  constructor(host: EngineHost, private ctx: AbcHost, buddy: HeroId) {
    this.buddyId = buddy;
    this.stage = createStage(host, 'abc', '#9AD8FF');
    this.buildWorld();
    this.buildCast(buddy);
    this.buildGarden();
    this.buildPicnic();
    this.stage.mats.freezeAll();
    this.pointer = new CanvasPointer(host.canvas);
    this.pointer.handlers = {
      down: (x, y) => this.pointerDown(x, y),
      move: (x, y) => this.pointerMove(x, y),
      up: (x, y, drag) => this.pointerUp(x, y, drag),
      tap: (x, y) => this.tap(x, y),
    };
    this.setCamera(SHOTS.menu);
    this.scene.onBeforeRenderObservable.add(() => this.update());
  }

  // ---------------------------------------------------------------- world

  private buildWorld(): void {
    const { scene, mats } = this.stage;
    islandGround(scene, mats, 30, { grass: '#9BE58A', grass2: '#6FCF6A' });
    const b = new PropBatch(scene);
    // Rolling hills behind the meadow.
    b.ball('#7AD86F', -18, -2, 26, 26, 10, 14, 20);
    b.ball('#8EE07A', 6, -3, 30, 30, 11, 14, 20);
    b.ball('#6FCF6A', 24, -2, 22, 20, 9, 14, 20);
    // Stone path linking the three areas.
    for (let i = 0; i < 22; i++) {
      const x = -12 + i * 1.15;
      const z = -3.4 + Math.sin(i * 0.5) * 0.6;
      b.cyl(i % 2 ? '#F3E6C8' : '#EADBB8', x, 0.05, z, 0.9, 0.95, 0.1, 10);
    }
    // Garden terraces.
    for (let r = 0; r < 3; r++) b.box(['#C8925E', '#B98352', '#A87447'][r], GARDEN_CENTRE.x, r * 0.5 + 0.2, GARDEN_CENTRE.z + r * 1.5, 12.4, 0.4 + r * 0, 1.4);
    for (let r = 0; r < 3; r++) b.box('#7AD86F', GARDEN_CENTRE.x, r * 0.5 + 0.42, GARDEN_CENTRE.z + r * 1.5, 12.2, 0.06, 1.3);
    // Pond for Dottie Duck.
    b.cyl('#BDE9FF', -3.8, 0.04, -0.8, 4.4, 4.6, 0.06, 28);
    b.cyl('#5EC8F2', -3.8, 0.06, -0.8, 3.8, 3.8, 0.06, 28);
    for (let i = 0; i < 3; i++) b.cyl('#4DB860', -4.8 + i * 1.1, 0.1, -0.2 - (i % 2) * 0.9, 0.7, 0.7, 0.04, 10);
    // Professor Hoot's tree-stump podium.
    b.cyl('#A8774C', 0, 0.45, 0, 1.6, 1.9, 0.9, 18);
    b.cyl('#E5C08F', 0, 0.91, 0, 1.5, 1.5, 0.04, 18);
    // Picnic blanket (checks) and the basket.
    for (let ix = 0; ix < 6; ix++)
      for (let iz = 0; iz < 4; iz++)
        b.box((ix + iz) % 2 ? '#FF7A8A' : '#FFFFFF', PICNIC_CENTRE.x - 3 + ix * 1.0 + 0.5, 0.04, PICNIC_CENTRE.z + iz * 0.9 - 0.4, 1, 0.04, 0.9);
    // Balloon stand: an arch with bunting.
    b.cyl('#FFFFFF', HUNT_CENTRE.x - 6.5, 1.8, HUNT_CENTRE.z, 0.3, 0.36, 3.6, 10);
    b.cyl('#FFFFFF', HUNT_CENTRE.x + 6.5, 1.8, HUNT_CENTRE.z, 0.3, 0.36, 3.6, 10);
    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      const x = HUNT_CENTRE.x - 6.5 + t * 13;
      const y = 3.5 - Math.sin(t * Math.PI) * 0.6;
      const flag = b.cyl(BALLOON_COLOURS[i % BALLOON_COLOURS.length], x, y, HUNT_CENTRE.z, 0, 0.55, 0.5, 3);
      flag.rotation.z = Math.PI;
    }
    // Scenery.
    const trees: [number, number, number][] = [[-20, 8, 1.2], [-17, 12, 1], [-22, -2, 1.1], [18, 9, 1.2], [21, 2, 1], [16, 13, 0.9], [-6, 16, 1.1], [7, 17, 1], [-14, -9, 0.9], [15, -8, 0.8]];
    trees.forEach(([x, z, s], i) => (i % 3 === 2 ? pine(b, x, z, s) : tree(b, x, z, s, i)));
    for (let i = 0; i < 46; i++) {
      const a = i * 2.39996;
      const r = 6 + (i % 9) * 2.2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r * 0.8 + 2;
      if (Math.abs(z - -3.4) < 1.2 && Math.abs(x) < 14) continue;
      if (Math.hypot(x - GARDEN_CENTRE.x, z - GARDEN_CENTRE.z - 1.5) < 7.5) continue;
      if (Math.hypot(x - PICNIC_CENTRE.x, z - PICNIC_CENTRE.z) < 5) continue;
      if (Math.hypot(x - HUNT_CENTRE.x, z - HUNT_CENTRE.z) < 7) continue;
      if (Math.hypot(x + 3.8, z + 0.8) < 2.8 || Math.hypot(x, z) < 2) continue;
      if (i % 5 === 0) bush(b, x, z, 0.7);
      else if (i % 7 === 0) mushroom(b, x, z, 1.2);
      else if (i % 11 === 0) rock(b, x, z, 0.6);
      else flower(b, x, z, i, 1.3);
    }
    b.merge('meadow', mats);
    for (let i = 0; i < 6; i++) {
      const m = cloud(scene, mats, `abcCloud${i}`, 1 + (i % 3) * 0.3);
      if (m) this.clouds.push({ m, speed: 0.25 + (i % 3) * 0.12, x: -40 + i * 15, y: 13 + (i % 3) * 2, z: 30 + (i % 2) * 8 });
    }
    // Butterflies flutter around the flowers.
    for (let i = 0; i < 5; i++) {
      const node = new TransformNode(`butterfly${i}`, scene);
      const bb = new PropBatch(scene);
      const c = ['#FF9CBC', '#FFD23F', '#9B8CFF', '#4CC9F0', '#FF9F1C'][i];
      bb.ball(c, -0.14, 0, 0, 0.26, 0.04, 0.2, 8);
      bb.ball(c, 0.14, 0, 0, 0.26, 0.04, 0.2, 8);
      bb.ball('#2A1E3B', 0, 0, 0, 0.05, 0.05, 0.2, 6);
      bb.merge(`butterflyMesh${i}`, mats, { ao: false, parent: node, emissive: 0.4 });
      this.butterflies.push({ node, phase: i * 1.3, r: 2 + i * 0.6, c: new Vector3(-16 + i * 8, 1.4, -1 + (i % 2) * 6) });
    }
    // Tappable station markers (big invisible targets) for the menu view.
    const stations: [AbcGame, Vector3, number][] = [
      ['garden', GARDEN_CENTRE.add(new Vector3(0, 1, 1.5)), 9],
      ['hunt', HUNT_CENTRE.add(new Vector3(0, 3, 0)), 9],
      ['picnic', PICNIC_CENTRE.add(new Vector3(0, 1, 1)), 7],
    ];
    for (const [id, p, d] of stations) {
      const node = new TransformNode(`station_${id}`, scene);
      node.position.copyFrom(p);
      const proxy = pickProxy(scene, `stationPick_${id}`, d, node);
      proxy.metadata = { station: id };
      this.stationProxies.push(proxy);
    }
    // Two idle balloons tied to the arch so the area reads as "balloons" from afar.
    for (let i = 0; i < 3; i++) {
      const bl = this.makeBalloon('', HUNT_CENTRE.x + [-6.5, 6.5, -5.6][i], 4.4 + i * 0.5, HUNT_CENTRE.z + (i === 2 ? 0.6 : 0), BALLOON_COLOURS[i + 2]);
      bl.state = 'float';
      bl.root.metadata = { decor: true };
      this.balloons.push(bl);
    }
  }

  private actor(rig: Rig, x: number, y: number, z: number): Actor {
    rig.root.position.set(x, y, z);
    castShadows(this.stage, rig);
    return { rig, anim: new RigAnimator(rig), talk: 0, home: new Vector3(x, y, z) };
  }

  private buildCast(buddy: HeroId): void {
    const { scene, mats, low } = this.stage;
    // Professor Hoot: the owl teacher, with round glasses.
    const owl = buildCritter(scene, mats, 'owl', !low);
    const glassMat = mats.color('#2A1E3B', { emissive: 0.1 });
    for (const side of owl.model ? [] : [-1, 1]) {
      const ring = CreateTorus(`hootGlass${side}`, { diameter: 0.3, thickness: 0.035, tessellation: 18 }, scene);
      ring.material = glassMat;
      ring.parent = owl.head;
      ring.position.set(side * 0.15, 0.37, -0.42);
      ring.rotation.x = Math.PI / 2;
      ring.isPickable = false;
    }
    this.hoot = this.actor(owl, 0, 0.93, 0);
    this.hoot.rig.root.scaling.setAll(1.25);
    const hp = pickProxy(scene, 'pickHoot', 2.4, owl.root, 1);
    hp.metadata = { actor: 'hoot' };
    // Bun-Bun: a white bunny with a flower behind one ear.
    const bunny = buildCritter(scene, mats, 'bunny', !low);
    if (!bunny.model) {
      const fl = CreateSphere('bunFlower', { diameter: 0.22, segments: 8 }, scene);
      fl.material = mats.color('#FF5D8F');
      fl.parent = bunny.head;
      fl.position.set(0.3, 0.62, -0.05);
    }
    this.bun = this.actor(bunny, PICNIC_CENTRE.x + 0.4, 0.05, PICNIC_CENTRE.z + 2.4);
    this.bun.rig.root.scaling.setAll(1.3);
    const bp = pickProxy(scene, 'pickBun', 2.4, bunny.root, 1);
    bp.metadata = { actor: 'bun' };
    // Dottie Duck paddles in the pond.
    const duck = buildCritter(scene, mats, 'duck', !low);
    this.duck = this.actor(duck, -3.8, 0.02, -0.4);
    const dp = pickProxy(scene, 'pickDuck', 2.2, duck.root, 0.8);
    dp.metadata = { actor: 'duck' };
    // Picnic basket next to Bun-Bun.
    this.basket = new TransformNode('basket', scene);
    this.basket.position.set(PICNIC_CENTRE.x + 2, 0.05, PICNIC_CENTRE.z + 1.8);
    const kb = new PropBatch(scene);
    kb.cyl('#D9A066', 0, 0.45, 0, 1.6, 1.3, 0.9, 16);
    kb.cyl('#C48A50', 0, 0.9, 0, 1.66, 1.66, 0.12, 16);
    const handle = kb.torus('#B37A44', 0, 0.95, 0, 1.3, 0.1, 20);
    handle.rotation.x = Math.PI / 2;
    kb.ball('#FF5D73', -0.3, 0.92, 0.1, 0.36);
    kb.ball('#FFD23F', 0.25, 0.95, -0.1, 0.32);
    kb.merge('basketMesh', mats, { parent: this.basket });
    const bkp = pickProxy(scene, 'pickBasket', 2.2, this.basket, 0.6);
    bkp.metadata = { actor: 'bun' };
    this.setBuddy(buddy);
  }

  setBuddy(id: HeroId): void {
    if (this.buddy && this.buddyId === id) return;
    this.buddy?.rig.root.dispose();
    this.buddyId = id;
    const rig = buildHero(this.scene, this.stage.mats, HEROES[id], !this.stage.low);
    this.buddy = this.actor(rig, 2.2, 0, -1.2);
    const p = pickProxy(this.scene, 'pickBuddy', 2.4, rig.root, 1);
    p.metadata = { actor: 'buddy' };
  }

  private letterTexture(text: string, bg: string): DynamicTexture {
    const key = `${text}|${bg}`;
    let t = this.letterTex.get(key);
    if (!t) {
      t = glyphTexture(this.scene, `glyph_${key}`, text, bg, '#FFFFFF', 256);
      this.letterTex.set(key, t);
    }
    return t;
  }

  private buildGarden(): void {
    const rows = [LETTERS.slice(0, 9), LETTERS.slice(9, 18), LETTERS.slice(18)];
    rows.forEach((row, r) => {
      row.forEach((info, i) => {
        const x = GARDEN_CENTRE.x + (i - (row.length - 1) / 2) * 1.3;
        const y = r * 0.5 + 0.45 + 0.5;
        const z = GARDEN_CENTRE.z + r * 1.5;
        const mesh = CreateBox(`block_${info.upper}`, { size: 0.95 }, this.scene);
        mesh.material = texturedMaterial(this.scene, `blockMat_${info.upper}`, this.letterTexture(info.upper, info.colour), 0.32);
        mesh.position.set(x, y, z);
        mesh.rotation.y = (i - 4) * -0.04;
        mesh.metadata = { block: info.upper };
        mesh.isPickable = true;
        if (this.stage.shadows) this.stage.shadows.addShadowCaster(mesh, false);
        const block: Block = { letter: info.upper, mesh, base: mesh.position.clone(), hop: 0, star: null };
        this.blocks.push(block);
        if (this.ctx.isFound(info.upper)) this.addStar(block);
      });
    });
  }

  private addStar(b: Block): void {
    if (b.star) return;
    const s = createStarMesh(`star_${b.letter}`, this.scene, 0.24, 0.11, 0.08);
    s.material = this.stage.mats.color('#FFD23F', { emissive: 0.45 });
    s.parent = b.mesh;
    s.position.set(0, 0.72, 0);
    s.isPickable = false;
    b.star = s;
  }

  private buildPicnic(): void {
    // Picture cards are created per question in startPicnicQuestion.
  }

  // ---------------------------------------------------------------- modes

  /** Called when the child arrives from the map. */
  async enter(firstVisit: boolean): Promise<void> {
    this.setMode('menu');
    this.setCamera({ pos: new Vector3(0, 22, -38), target: new Vector3(0, 0, 6) });
    this.flyTo(SHOTS.menu, 2.2);
    this.hoot.anim.play('wave', 1.6);
    this.buddy.anim.play('hop');
    await new Promise((r) => setTimeout(r, 900));
    await this.ctx.say(firstVisit ? ['abc_intro', 'abc_menu'] : ['abc_menu'], 0.3);
  }

  setMode(mode: AbcMode | string): void {
    if (mode !== 'menu' && mode !== 'garden' && mode !== 'hunt' && mode !== 'picnic') return;
    this.roundToken++;
    this.busy = false;
    this.mode = mode;
    this.clearBalloons();
    this.clearCards();
    this.stationProxies.forEach((p) => (p.isPickable = mode === 'menu'));
    this.ctx.onModeChange(mode);
    this.flyTo(SHOTS[mode], 1.4);
    // Move the buddy to the active area so the child always has a friend nearby.
    const spots: Record<AbcMode, Vector3> = {
      menu: new Vector3(2.2, 0, -1.2),
      garden: new Vector3(-5, 0.95, 3.2),
      hunt: new Vector3(-4.6, 0, 8.2),
      picnic: new Vector3(8.2, 0.05, 4.8),
    };
    this.buddy.home.copyFrom(spots[mode]);
  }

  async startGame(game: GameId): Promise<void> {
    if (game !== 'garden' && game !== 'hunt' && game !== 'picnic') return;
    this.setMode(game);
    const token = this.roundToken;
    await new Promise((r) => setTimeout(r, 1000));
    if (token !== this.roundToken) return;
    if (game === 'garden') {
      await this.ctx.say('garden_intro');
    } else if (game === 'hunt') {
      this.round = buildRound(this.ctx.roundsDone('hunt'), this.ctx.mastery(), 5, this.rand);
      this.q = 0;
      this.firstTry = 0;
      await this.ctx.say('hunt_intro');
      if (token === this.roundToken) this.huntQuestion();
    } else {
      this.round = buildRound(this.ctx.roundsDone('picnic'), this.ctx.mastery(), 4, this.rand).map((r) => ({ ...r, choices: r.choices.slice(0, 3) }));
      this.q = 0;
      this.firstTry = 0;
      await this.ctx.say('feed_intro');
      if (token === this.roundToken) this.picnicQuestion();
    }
  }

  /** Replay the current instruction (the big ear button). */
  repeatPrompt(): void {
    if (this.mode === 'menu') void this.ctx.say('abc_menu');
    else if (this.mode === 'garden') void this.ctx.say('garden_intro');
    else if (this.round[this.q]) this.speakPrompt();
  }

  private speakPrompt(): Promise<void> {
    const r = this.round[this.q];
    if (!r) return Promise.resolve();
    if (this.mode === 'hunt') return this.ctx.say([r.lower ? 'hunt_lower' : 'hunt_prompt', voiceKeys.name(r.target)], 0.1);
    return this.ctx.say(['feed_prompt', voiceKeys.name(r.target)], 0.1);
  }

  // ---------------------------------------------------------------- Balloon hunt

  private makeBalloon(text: string, x: number, y: number, z: number, colour: string): Balloon {
    const root = new TransformNode(`balloon_${text}_${Math.random().toString(36).slice(2, 6)}`, this.scene);
    root.position.set(x, y, z);
    const body = CreateSphere(`balloonBody`, { diameter: 1.6, segments: 18 }, this.scene);
    body.scaling.set(1, 1.18, 1);
    const mat = new StandardMaterial('balloonMat', this.scene);
    mat.diffuseColor = Color3.FromHexString(colour);
    mat.emissiveColor = Color3.FromHexString(colour).scale(0.3);
    mat.specularColor = new Color3(0.9, 0.9, 0.9);
    mat.specularPower = 60;
    body.material = mat;
    body.parent = root;
    body.isPickable = !!text;
    const knot = CreateCylinder('knot', { diameterTop: 0.05, diameterBottom: 0.22, height: 0.18, tessellation: 8 }, this.scene);
    knot.material = mat;
    knot.parent = root;
    knot.position.y = -0.98;
    knot.isPickable = false;
    const string = CreateCylinder('string', { diameter: 0.025, height: 2.2, tessellation: 4 }, this.scene);
    string.material = this.stage.mats.color('#FFFFFF');
    string.parent = root;
    string.position.y = -2.1;
    string.isPickable = false;
    if (text) {
      const plane = CreatePlane('balloonGlyph', { size: 1.25 }, this.scene);
      const pm = new StandardMaterial('balloonGlyphMat', this.scene);
      pm.diffuseTexture = this.letterTexture(text, '');
      pm.useAlphaFromDiffuseTexture = true;
      pm.emissiveColor = new Color3(1, 1, 1);
      pm.disableLighting = true;
      plane.material = pm;
      plane.parent = root;
      plane.position.set(0, 0.05, -0.83);
      plane.isPickable = false;
      body.metadata = { balloon: true };
    }
    return { letter: text, root, body, x, y, phase: Math.random() * 6, state: 'rise', t: 0, hint: 0, wobble: 0 };
  }

  private clearBalloons(): void {
    this.balloons = this.balloons.filter((b) => {
      if (b.root.metadata?.decor) return true;
      b.root.dispose(false, true);
      return false;
    });
  }

  private huntQuestion(): void {
    this.clearBalloons();
    this.misses = 0;
    const r = this.round[this.q];
    const n = r.choices.length;
    r.choices.forEach((l, i) => {
      const x = HUNT_CENTRE.x + (i - (n - 1) / 2) * (n > 3 ? 2.6 : 3.1);
      const glyph = r.lower ? l.toLowerCase() : l;
      const b = this.makeBalloon(glyph, x, 0.5, HUNT_CENTRE.z - 0.5, BALLOON_COLOURS[(i + this.q) % BALLOON_COLOURS.length]);
      b.letter = l;
      b.y = 4.3 + (i % 2) * 0.5;
      b.t = -i * 0.15;
      this.balloons.push(b);
    });
    this.busy = false;
    void this.speakPrompt();
  }

  private async tapBalloon(b: Balloon): Promise<void> {
    if (this.busy || b.state === 'pop' || b.state === 'gone') return;
    const r = this.round[this.q];
    if (!r) return;
    if (b.letter === r.target) {
      this.busy = true;
      b.state = 'pop';
      b.t = 0;
      this.ctx.sfx('pop');
      const p = b.root.position.clone();
      this.stage.particles.burst('confetti', p, 26, '#FFD23F', '#FF5D8F');
      this.stage.particles.burst('sparkle', p, 16, '#FFFFFF', '#FFE066');
      if (this.misses === 0) this.firstTry++;
      this.ctx.correct(r.target);
      this.buddy.anim.play('celebrate', 1.4);
      this.hoot.anim.play('hop');
      const token = this.roundToken;
      await this.ctx.praise();
      if (token !== this.roundToken) return;
      await this.ctx.say(voiceKeys.phonic(r.target));
      if (token !== this.roundToken) return;
      this.q++;
      if (this.q >= this.round.length) await this.finishRound('hunt');
      else this.huntQuestion();
    } else {
      this.misses++;
      b.wobble = 1;
      this.ctx.sfx('boing');
      this.buddy.anim.play('interact', 1);
      const target = this.balloons.find((x) => x.letter === r.target && x.state !== 'gone');
      if (this.misses >= 2 && target) target.hint = 4;
      await this.ctx.say('try_again');
      if (this.mode === 'hunt') void this.speakPrompt();
    }
  }

  // ---------------------------------------------------------------- Picnic

  private pictureMaterial(word: string): StandardMaterial {
    let m = this.pictureMats.get(word);
    if (m) return m;
    const tex = new DynamicTexture(`pic_${word}`, { width: 256, height: 256 }, this.scene, true);
    const c = tex.getContext() as unknown as CanvasRenderingContext2D;
    c.fillStyle = '#FFFFFF';
    c.fillRect(0, 0, 256, 256);
    c.strokeStyle = '#FFD23F';
    c.lineWidth = 14;
    c.strokeRect(7, 7, 242, 242);
    drawPicture(c, word, 220, 18, 18);
    tex.update(true);
    m = texturedMaterial(this.scene, `picMat_${word}`, tex, 0.5);
    this.pictureMats.set(word, m);
    return m;
  }

  private clearCards(): void {
    this.cards.forEach((c) => c.root.dispose(false, false));
    this.cards = [];
    this.dragCard = null;
  }

  private picnicQuestion(): void {
    this.clearCards();
    this.misses = 0;
    const r = this.round[this.q];
    const n = r.choices.length;
    r.choices.forEach((l, i) => {
      const info = letterInfo(l);
      const root = new TransformNode(`card_${info.word}`, this.scene);
      const x = PICNIC_CENTRE.x - 1.2 + (i - (n - 1) / 2) * 2.3;
      const home = new Vector3(x, 0.9, PICNIC_CENTRE.z - 0.6);
      root.position.copyFrom(home).addInPlace(new Vector3(0, 3, 0));
      const back = CreateBox('cardBack', { width: 1.7, height: 1.7, depth: 0.12 }, this.scene);
      back.material = this.stage.mats.color('#FFD23F', { emissive: 0.3 });
      back.parent = root;
      back.metadata = { card: info.word };
      const face = CreatePlane('cardFace', { size: 1.5 }, this.scene);
      face.material = this.pictureMaterial(info.word);
      face.parent = root;
      face.position.z = -0.07;
      face.metadata = { card: info.word };
      root.rotation.x = 0.55;
      if (this.stage.shadows) this.stage.shadows.addShadowCaster(back, false);
      this.cards.push({ word: info.word, letter: l, root, home, state: 'idle', t: -i * 0.12, wobble: 0, hint: 0 });
    });
    this.busy = false;
    void this.speakPrompt();
  }

  private cardFromMesh(m: Mesh | null | undefined): Card | undefined {
    const w = m?.metadata?.card;
    return w ? this.cards.find((c) => c.word === w && c.state !== 'eaten') : undefined;
  }

  private async dropCard(card: Card): Promise<void> {
    const r = this.round[this.q];
    if (!r || this.busy) {
      card.state = 'return';
      return;
    }
    if (card.letter === r.target) {
      this.busy = true;
      card.state = 'eaten';
      card.t = 0;
      if (this.misses === 0) this.firstTry++;
      this.ctx.correct(r.target);
      this.ctx.sfx('munch');
      this.bun.anim.play('celebrate', 1.5);
      this.buddy.anim.play('hop');
      this.stage.particles.burst('sparkle', this.basket.position.add(new Vector3(0, 1.4, 0)), 22, '#FFE066', '#FF9CBC');
      const token = this.roundToken;
      await this.ctx.say(['bun_yum']);
      if (token !== this.roundToken) return;
      await this.ctx.say(voiceKeys.phonic(r.target));
      if (token !== this.roundToken) return;
      this.q++;
      if (this.q >= this.round.length) await this.finishRound('picnic');
      else this.picnicQuestion();
    } else {
      this.misses++;
      card.state = 'return';
      card.wobble = 1;
      this.ctx.sfx('soft');
      const target = this.cards.find((c) => c.letter === r.target);
      if (this.misses >= 2 && target) target.hint = 4;
      await this.ctx.say('try_again');
      // A helping hint: hear the sound with its word.
      if (this.mode === 'picnic' && this.misses >= 1) await this.ctx.say(voiceKeys.phonic(r.target));
    }
  }

  private async finishRound(game: AbcGame): Promise<void> {
    const stars = starsForRound(this.firstTry, this.round.length);
    this.ctx.sfx('celebrate');
    this.stage.particles.confetti(SHOTS[game].target.add(new Vector3(0, 1.5, -1)));
    this.buddy.anim.play('celebrate', 2);
    this.hoot.anim.play('celebrate', 2);
    this.bun.anim.play('celebrate', 2);
    this.ctx.roundDone(game, stars);
  }

  // ---------------------------------------------------------------- input

  private pick(x: number, y: number) {
    return this.scene.pick(x, y, (m) => m.isPickable && m.isEnabled() && !!m.metadata);
  }

  private pointerDown(x: number, y: number): void {
    if (!this.enabled || this.mode !== 'picnic' || this.busy) return;
    const card = this.cardFromMesh(this.pick(x, y)?.pickedMesh as Mesh | undefined);
    if (card && card.state === 'idle') {
      this.dragCard = card;
    }
  }

  private pointerMove(x: number, y: number): void {
    const card = this.dragCard;
    if (!card) return;
    card.state = 'drag';
    const ray = this.scene.createPickingRay(x, y, null, this.stage.camera);
    const d = ray.intersectsPlane(this.dragPlane);
    if (d !== null) {
      const p = ray.origin.add(ray.direction.scale(d));
      p.x = clamp(p.x, PICNIC_CENTRE.x - 6, PICNIC_CENTRE.x + 6);
      p.z = clamp(p.z, PICNIC_CENTRE.z - 3, PICNIC_CENTRE.z + 4);
      card.root.position.set(p.x, 1.4, p.z);
    }
  }

  private pointerUp(_x: number, _y: number, wasDrag: boolean): void {
    const card = this.dragCard;
    this.dragCard = null;
    if (!card || !wasDrag || card.state !== 'drag') return;
    const near = Vector3.Distance(new Vector3(card.root.position.x, 0, card.root.position.z), new Vector3(this.basket.position.x, 0, this.basket.position.z)) < 2.4
      || Vector3.Distance(new Vector3(card.root.position.x, 0, card.root.position.z), new Vector3(this.bun.rig.root.position.x, 0, this.bun.rig.root.position.z)) < 2.2;
    if (near) void this.dropCard(card);
    else card.state = 'return';
  }

  private tap(x: number, y: number): void {
    if (!this.enabled || this.cam) return;
    const hit = this.pick(x, y);
    const m = hit?.pickedMesh as Mesh | undefined;
    const meta = m?.metadata;
    if (!meta) return;
    if (meta.station && this.mode === 'menu') {
      this.ctx.sfx('whoosh');
      void this.startGame(meta.station as GameId);
    } else if (meta.block && this.mode === 'garden') {
      void this.tapBlock(this.blocks.find((b) => b.letter === meta.block)!);
    } else if (meta.balloon && this.mode === 'hunt') {
      const b = this.balloons.find((bl) => bl.body === m);
      if (b) void this.tapBalloon(b);
    } else if (meta.card && this.mode === 'picnic') {
      const card = this.cardFromMesh(m);
      // Tapping works too: forgiving for children who cannot drag yet.
      if (card && card.state === 'idle') void this.dropCard(card);
    } else if (meta.actor) {
      this.tapActor(meta.actor as string);
    }
  }

  private tapActor(who: string): void {
    if (who === 'hoot') {
      this.hoot.anim.play('wave', 1.4);
      this.ctx.sfx('hoot');
      if (this.mode === 'menu') void this.ctx.say('hoot_hello');
    } else if (who === 'bun') {
      this.bun.anim.play('hop');
      if (this.mode !== 'picnic') {
        this.ctx.sfx('munch');
        void this.ctx.say('bun_yum');
      } else if (!this.busy) void this.ctx.say('drag_hint');
    } else if (who === 'duck') {
      this.duck.anim.play('hop');
      this.ctx.sfx('quack');
      void this.ctx.say('duck_hello');
    } else if (who === 'buddy') {
      this.buddy.anim.play(Math.random() > 0.5 ? 'wave' : 'celebrate', 1.3);
      this.ctx.sfx('boing');
    }
    const a = { hoot: this.hoot, bun: this.bun, duck: this.duck, buddy: this.buddy }[who];
    if (a) this.stage.particles.burst('sparkle', a.rig.root.position.add(new Vector3(0, 1.8, 0)), 12, '#FFFFFF', '#FFE066');
  }

  private async tapBlock(b: Block): Promise<void> {
    b.hop = 1;
    this.ctx.sfx('chime');
    this.stage.particles.burst('sparkle', b.mesh.position.add(new Vector3(0, 0.6, -0.4)), 14, '#FFFFFF', letterInfo(b.letter).colour);
    const fresh = this.ctx.letterFound(b.letter);
    this.ctx.showLetterCard(b.letter);
    this.buddy.anim.play(fresh ? 'celebrate' : 'hop', 1.2);
    if (fresh) {
      this.addStar(b);
      this.ctx.sfx('star');
    }
    await this.ctx.say(voiceKeys.phonic(b.letter));
  }

  // ---------------------------------------------------------------- camera & update

  private setCamera(s: CamShot): void {
    this.stage.camera.position.copyFrom(s.pos);
    this.stage.camera.setTarget(s.target.clone());
    this.camTarget = s.target.clone();
  }

  private camTarget = SHOTS.menu.target.clone();

  private flyTo(to: CamShot, dur: number): void {
    this.cam = { from: { pos: this.stage.camera.position.clone(), target: this.camTarget.clone() }, to, t: 0, dur };
  }

  private update(): void {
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
      // Slow breathing sway so the view never feels frozen.
      const base = SHOTS[this.mode];
      const sway = Math.sin(this.time * 0.3) * 0.35;
      this.stage.camera.position.set(base.pos.x + sway, base.pos.y + Math.sin(this.time * 0.23) * 0.12, base.pos.z);
      this.stage.camera.setTarget(base.target);
    }
    const camPos = this.stage.camera.position;
    // Characters: idle life, talking bob, face the camera.
    for (const a of [this.hoot, this.bun, this.duck, this.buddy]) {
      const p = a.rig.root.position;
      const toHome = a.home.subtract(p);
      toHome.y = 0;
      const dist = toHome.length();
      if (dist > 0.1) {
        const step = Math.min(dist, dt * 4.2);
        p.addInPlace(toHome.normalize().scale(step));
        p.y = damp(p.y, a.home.y, 8, dt);
        a.anim.state = dist > 2.5 ? 'run' : 'walk';
        a.anim.speed = dist > 2.5 ? 1 : 0.6;
        a.anim.facing = toHome.x > 0 ? 1 : -1;
      } else {
        a.anim.state = 'idle';
        a.anim.facing = 0;
        a.rig.root.rotation.y = damp(a.rig.root.rotation.y, Math.atan2(-(camPos.x - p.x), -(camPos.z - p.z)), 4, dt);
      }
      a.talk = Math.max(0, a.talk - dt);
      const tk = a.talk > 0 ? Math.abs(Math.sin(this.time * 14)) * 0.06 : 0;
      a.rig.head.scaling.y = 1 - tk;
      a.rig.head.scaling.x = 1 + tk * 0.5;
      a.anim.update(dt);
    }
    if (this.speaking) {
      const who = this.mode === 'picnic' ? this.bun : this.hoot;
      who.talk = 0.15;
    }
    // Dottie paddles in little circles.
    this.duck.home.set(-3.8 + Math.cos(this.time * 0.35) * 1.1, 0.02, -0.8 + Math.sin(this.time * 0.35) * 0.9);
    // Garden blocks hop when tapped.
    for (const b of this.blocks) {
      b.hop = Math.max(0, b.hop - dt * 1.8);
      const k = b.hop > 0 ? Math.sin((1 - b.hop) * Math.PI) : 0;
      b.mesh.position.y = b.base.y + k * 0.9 + Math.sin(this.time * 2 + b.base.x) * 0.02;
      b.mesh.rotation.y = (1 - b.hop) * 0 + (b.hop > 0 ? (1 - b.hop) * Math.PI * 2 : 0);
      if (b.star) b.star.rotation.y += dt * 2;
    }
    // Balloons rise in, float, wobble, glow as a hint and pop.
    for (const b of this.balloons) {
      b.t += dt;
      b.wobble = Math.max(0, b.wobble - dt * 1.5);
      b.hint = Math.max(0, b.hint - dt);
      if (b.state === 'rise') {
        const k = clamp(b.t / 1.1, 0, 1);
        b.root.position.y = 0.5 + (b.y - 0.5) * easeOutBack(k);
        if (k >= 1) b.state = 'float';
      } else if (b.state === 'float') {
        b.root.position.y = b.y + Math.sin(this.time * 1.4 + b.phase) * 0.2;
        b.root.position.x = (b.root.metadata?.decor ? b.root.position.x : b.root.position.x) + Math.sin(this.time * 0.9 + b.phase) * 0.002;
      } else if (b.state === 'pop') {
        const k = clamp(b.t / 0.18, 0, 1);
        b.root.scaling.setAll(1 + k * 0.5);
        if (k >= 1) {
          b.state = 'gone';
          b.root.setEnabled(false);
        }
      }
      b.root.rotation.z = Math.sin(this.time * 20) * b.wobble * 0.25 + Math.sin(this.time * 1.1 + b.phase) * 0.05;
      if (b.state !== 'pop') b.root.scaling.setAll(1 + (b.hint > 0 ? Math.abs(Math.sin(this.time * 6)) * 0.12 : 0));
    }
    // Picture cards drop in, return home, or fly into the basket.
    for (const c of this.cards) {
      c.t += dt;
      c.wobble = Math.max(0, c.wobble - dt * 1.5);
      c.hint = Math.max(0, c.hint - dt);
      const p = c.root.position;
      if (c.state === 'idle') {
        const k = clamp(c.t / 0.6, 0, 1);
        const y = c.home.y + (1 - easeOutBack(k)) * 3 + Math.sin(this.time * 2 + c.home.x) * 0.05;
        p.set(damp(p.x, c.home.x, 10, dt), y, damp(p.z, c.home.z, 10, dt));
      } else if (c.state === 'return') {
        p.x = damp(p.x, c.home.x, 8, dt);
        p.y = damp(p.y, c.home.y, 8, dt);
        p.z = damp(p.z, c.home.z, 8, dt);
        if (Vector3.Distance(p, c.home) < 0.05) c.state = 'idle';
      } else if (c.state === 'eaten') {
        const target = this.basket.position.add(new Vector3(0, 1.1, 0));
        p.x = damp(p.x, target.x, 7, dt);
        p.y = damp(p.y, target.y + Math.max(0, 0.6 - c.t) * 2, 7, dt);
        p.z = damp(p.z, target.z, 7, dt);
        c.root.scaling.setAll(Math.max(0.01, 1 - c.t * 1.3));
        if (c.t > 0.8) c.root.setEnabled(false);
      }
      if (c.state !== 'eaten') c.root.scaling.setAll(1 + (c.hint > 0 ? Math.abs(Math.sin(this.time * 6)) * 0.1 : 0) + (c.state === 'drag' ? 0.1 : 0));
      c.root.rotation.z = Math.sin(this.time * 20) * c.wobble * 0.2;
      c.root.rotation.x = c.state === 'drag' ? 0.2 : 0.55;
    }
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > 55) c.x = -55;
      c.m.position.set(c.x, c.y + Math.sin(this.time * 0.3 + c.z) * 0.3, c.z);
    }
    for (const f of this.butterflies) {
      const a = this.time * 0.6 + f.phase;
      f.node.position.set(f.c.x + Math.cos(a) * f.r, f.c.y + Math.sin(a * 2.3) * 0.4, f.c.z + Math.sin(a) * f.r * 0.6);
      f.node.rotation.y = -a;
      f.node.scaling.x = 0.5 + Math.abs(Math.sin(this.time * 14 + f.phase)) * 0.6;
    }
  }

  speaking = false;

  // ---------------------------------------------------------------- tests

  /** Screen positions of interactive items, used by automated tests. */
  debug(): { mode: AbcMode; target: string | null; q: number; items: { id: string; x: number; y: number }[] } {
    const items: { id: string; x: number; y: number }[] = [];
    if (this.mode === 'garden') this.blocks.forEach((b) => items.push({ id: b.letter, ...projectToScreen(this.scene, b.mesh.position) }));
    if (this.mode === 'hunt') this.balloons.filter((b) => b.letter && b.state === 'float').forEach((b) => items.push({ id: b.letter, ...projectToScreen(this.scene, b.root.position) }));
    if (this.mode === 'picnic') this.cards.filter((c) => c.state === 'idle').forEach((c) => items.push({ id: c.letter, ...projectToScreen(this.scene, c.root.position) }));
    if (this.mode === 'menu') this.stationProxies.forEach((p) => items.push({ id: p.metadata.station, ...projectToScreen(this.scene, p.getAbsolutePosition()) }));
    items.push({ id: 'basket', ...projectToScreen(this.scene, this.basket.position.add(new Vector3(0, 0.8, 0))) });
    return { mode: this.mode, target: this.round[this.q]?.target ?? null, q: this.q, items };
  }

  get cameraMoving(): boolean {
    return !!this.cam;
  }

  render(): void {
    this.scene.render();
  }

  dispose(): void {
    this.pointer.dispose();
    this.scene.dispose();
  }
}
