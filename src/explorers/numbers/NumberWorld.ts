/**
 * Number Kingdom: Momo the little dragon's castle garden, with three games.
 *  - Feed Momo (count): give Momo N cupcakes; every tap is counted aloud
 *    with a big animated number, then Momo munches them up.
 *  - Shape Sort (shapes): a shape (with its colour) floats over the sorter;
 *    drag it, or tap the hole with the same shape.
 *  - Number Bubbles (pop): listen, then pop the bubble with that number.
 * Mistakes get a gentle wobble, a spoken hint and a glow, never a penalty.
 */
import type { HeroId } from '../../core/types';
import { Color3, CreatePlane, CreateSphere, Mesh, Plane, StandardMaterial, TransformNode, Vector3, type DynamicTexture, type Scene } from '../../engine/babylon';
import type { EngineHost } from '../../engine/EngineHost';
import { createShapeMesh, type PuffyShape } from '../../engine/shapes';
import { clamp, damp, easeOutBack } from '../../utilities/math';
import { COLOUR_WORDS, type ColourId } from '../audio/worldLines';
import { projectToScreen } from '../hub/HubScene';
import type { GameId } from '../store/progress';
import { BaseWorld, shuffle, starsFor, type Actor, type CamShot, type WorldHost } from '../worlds/BaseWorld';
import { buildCreature } from '../worlds/creatures';
import { bush, flower, glyphTexture, islandGround, pickProxy, pine, PropBatch, rock, tree } from '../worlds/kit';

const COUNT_C = new Vector3(-10, 0, 3);
const SHAPES_C = new Vector3(0, 0, 9);
const POP_C = new Vector3(10, 0, 3);

const SHOTS: Record<string, CamShot> = {
  menu: { pos: new Vector3(0, 9.5, -19), target: new Vector3(0, 1.6, 4) },
  count: { pos: new Vector3(-10, 5.4, -5.2), target: new Vector3(-10, 1.4, 3.4) },
  shapes: { pos: new Vector3(0, 6.6, 1.2), target: new Vector3(0, 1.6, 8.4) },
  pop: { pos: new Vector3(10, 4.4, -4.6), target: new Vector3(10, 3.2, 4.6) },
};

const SHAPE_COLOURS: ColourId[] = ['red', 'blue', 'yellow', 'green', 'purple', 'orange', 'pink'];
const BUBBLE_TINTS = ['#7FD8FF', '#FFB3E6', '#B8F2A0', '#FFE38A', '#C9B5FF'];

interface Cupcake {
  node: TransformNode;
  slot: Vector3;
  state: 'in' | 'tray' | 'fly' | 'plate' | 'eat' | 'gone';
  t: number;
  from: Vector3;
  to: Vector3;
}

interface Hole {
  shape: PuffyShape;
  node: TransformNode;
  mesh: Mesh;
  wobble: number;
  hint: number;
}

interface Bubble {
  n: number;
  root: TransformNode;
  body: Mesh;
  x: number;
  y: number;
  phase: number;
  state: 'rise' | 'float' | 'pop';
  t: number;
  wobble: number;
  hint: number;
}

/** Target counts for a Feed Momo round, growing gently with practice. */
export function countTargets(roundsDone: number, r: () => number): number[] {
  const [lo, hi] = roundsDone < 1 ? [2, 3] : roundsDone < 2 ? [2, 4] : roundsDone < 4 ? [3, 5] : roundsDone < 6 ? [3, 7] : [4, 10];
  return [0, 1, 2].map(() => lo + Math.floor(r() * (hi - lo + 1)));
}

/** Number range for Number Bubbles: 1-5, then 1-10, then up to 20. */
export function popRange(roundsDone: number): [number, number] {
  return roundsDone < 1 ? [1, 5] : roundsDone < 3 ? [1, 10] : [1, 20];
}

/** One Number Bubbles question: the target and its distinct choices. */
export function popQuestion(roundsDone: number, r: () => number, exclude: number[] = []): { target: number; choices: number[] } {
  const [lo, hi] = popRange(roundsDone);
  const span = hi - lo + 1;
  let target = lo + Math.floor(r() * span);
  for (let i = 0; i < 6 && exclude.includes(target); i++) target = lo + Math.floor(r() * span);
  const want = roundsDone < 1 ? 3 : 4;
  const set = new Set([target]);
  while (set.size < Math.min(want, span)) {
    // Mix near neighbours (harder) with random picks (easier).
    const near = target + (r() < 0.5 ? -1 : 1) * (1 + Math.floor(r() * 3));
    const pick = r() < 0.5 && near >= lo && near <= hi ? near : lo + Math.floor(r() * span);
    set.add(pick);
  }
  return { target, choices: shuffle([...set], r) };
}

/** Shapes available in Shape Sort for this much practice. */
export function shapePool(roundsDone: number): PuffyShape[] {
  return roundsDone < 1 ? ['circle', 'square', 'triangle'] : ['circle', 'square', 'triangle', 'star', 'heart'];
}

export class NumberWorld extends BaseWorld {
  private momo!: Actor;
  private cupcakes: Cupcake[] = [];
  private plate!: TransformNode;
  private onPlate = 0;
  private targets: number[] = [];
  private holes: Hole[] = [];
  private sorter!: TransformNode;
  private piece: { node: TransformNode; mesh: Mesh; shape: PuffyShape; colour: ColourId; home: Vector3; state: 'in' | 'idle' | 'drag' | 'back' | 'drop'; t: number; drop: Vector3; wobble: number } | null = null;
  private bubbles: Bubble[] = [];
  private stones: { mesh: Mesh; n: number; hop: number; base: number }[] = [];
  private flags: TransformNode[] = [];
  private stationProxies: Mesh[] = [];
  private q = 0;
  private total = 0;
  private firstTry = 0;
  private misses = 0;
  private popTarget = 0;
  private shapeQueue: PuffyShape[] = [];
  private dragPlane = Plane.FromPositionAndNormal(new Vector3(0, 2.2, 0), new Vector3(0, 1, 0));
  private glyphs = new Map<string, DynamicTexture>();
  private sparkleT = 0;
  protected buddySpots: Record<string, Vector3> = {
    menu: new Vector3(2.4, 0, -1.4),
    count: new Vector3(-13.2, 0, 2.2),
    shapes: new Vector3(-4.6, 0, 9.4),
    pop: new Vector3(6.6, 0, 2.6),
  };

  constructor(host: EngineHost, ctx: WorldHost, buddy: HeroId) {
    super(host, ctx, buddy, 'numbers', '#B9A6FF');
    this.scene.fogColor = Color3.FromHexString('#EDE6FF');
    this.buildWorld();
    this.buildCast(buddy);
    this.buildCount();
    this.buildSorter();
    this.stage.mats.freezeAll();
    this.setCamera(SHOTS.menu);
  }

  protected shot(mode: string): CamShot {
    return SHOTS[mode] ?? SHOTS.menu;
  }

  protected talker(): Actor | null {
    return this.momo;
  }

  private glyph(text: string, bg = ''): DynamicTexture {
    const key = `${text}|${bg}`;
    let t = this.glyphs.get(key);
    if (!t) {
      t = glyphTexture(this.scene, `ng_${key}`, text, bg, '#FFFFFF', 256);
      this.glyphs.set(key, t);
    }
    return t;
  }

  private glyphPlane(text: string, size: number, bg = ''): Mesh {
    const plane = createPlane(this.scene, `glyph_${text}`, size);
    const m = new StandardMaterial(`glyphMat_${text}`, this.scene);
    m.diffuseTexture = this.glyph(text, bg);
    m.useAlphaFromDiffuseTexture = !bg;
    m.emissiveColor = new Color3(1, 1, 1);
    m.disableLighting = true;
    plane.material = m;
    plane.isPickable = false;
    return plane;
  }

  // ------------------------------------------------------------- scenery

  private buildWorld(): void {
    const { scene, mats } = this.stage;
    islandGround(scene, mats, 30, { grass: '#A8E58C', grass2: '#7ED37A' });
    const b = new PropBatch(scene);
    // Candy hills.
    b.ball('#C5B3FF', -20, -2, 26, 26, 10, 14, 20);
    b.ball('#FFC6E5', 4, -3, 30, 30, 11, 14, 20);
    b.ball('#B5E8FF', 24, -2, 22, 20, 9, 14, 20);
    // Momo's castle: number-block towers with pointy roofs.
    const towers: [number, number, number, string, string][] = [
      [-7, 18, 7, '#FFB3C6', '#9B5DE5'],
      [-2.4, 20, 9.5, '#FFE38A', '#FF5D8F'],
      [2.4, 20, 9.5, '#B5E8FF', '#3A86FF'],
      [7, 18, 7, '#C9F2B5', '#2EC27E'],
    ];
    for (const [x, z, h, wall, roof] of towers) {
      b.cyl(wall, x, h / 2, z, 2.6, 2.8, h, 18);
      b.cyl(roof, x, h + 1.3, z, 0, 3.3, 2.6, 18);
      for (let i = 0; i < 3; i++) b.box('#FFFFFF', x, 2 + i * 2.2, z - 1.3, 0.7, 0.9, 0.1);
    }
    b.box('#F4E3FF', 0, 3, 19, 13, 6, 2);
    for (let i = 0; i < 7; i++) b.box('#F4E3FF', -6 + i * 2, 6.4, 19, 1.1, 0.9, 2);
    b.cyl('#8E5B3A', 0, 1.6, 17.9, 3, 3, 0.3, 24).rotation.x = Math.PI / 2;
    // Rainbow arch over the shape sorter.
    const bands = ['#FF5D73', '#FF9F1C', '#FFD23F', '#2EC27E', '#3A86FF', '#9B5DE5'];
    bands.forEach((c, i) => {
      const t = b.torus(c, 0, 0, 13.5, 16 - i * 0.7, 0.36, 40);
      t.rotation.x = Math.PI / 2;
      t.scaling.y = 0.999;
    });
    // Momo's cupcake table and the bubble fountain.
    b.cyl('#FFFFFF', COUNT_C.x, 0.5, COUNT_C.z - 1.6, 5.4, 5.6, 0.2, 32);
    b.cyl('#FF9CBC', COUNT_C.x, 0.26, COUNT_C.z - 1.6, 0.6, 0.9, 0.5, 12);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      b.ball(i % 2 ? '#FF9CBC' : '#FFFFFF', COUNT_C.x + Math.cos(a) * 2.75, 0.45, COUNT_C.z - 1.6 + Math.sin(a) * 2.75, 0.34, 0.24, 0.34, 8);
    }
    b.cyl('#BDE9FF', POP_C.x, 0.25, POP_C.z + 2, 4.6, 5, 0.5, 28);
    b.cyl('#5EC8F2', POP_C.x, 0.52, POP_C.z + 2, 4, 4, 0.06, 28);
    b.cyl('#E6F7FF', POP_C.x, 1.1, POP_C.z + 2, 0.7, 0.9, 1.3, 14);
    b.cyl('#BDE9FF', POP_C.x, 1.8, POP_C.z + 2, 1.8, 0.5, 0.3, 16);
    // Scenery.
    const trees: [number, number, number][] = [[-21, 8, 1.2], [-18, 13, 1], [-23, -2, 1.1], [19, 10, 1.2], [22, 2, 1], [16, 14, 0.9], [-14, -9, 0.9], [15, -8, 0.8], [-12, 15, 1]];
    trees.forEach(([x, z, s], i) => (i % 3 === 2 ? pine(b, x, z, s) : tree(b, x, z, s, i + 1)));
    for (let i = 0; i < 40; i++) {
      const a = i * 2.39996;
      const r = 7 + (i % 9) * 2.1;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r * 0.8 + 2;
      if (Math.abs(z + 3.2) < 1.4 && Math.abs(x) < 13) continue;
      if (Math.hypot(x - COUNT_C.x, z - COUNT_C.z) < 6 || Math.hypot(x - POP_C.x, z - POP_C.z - 1) < 6.5 || Math.hypot(x - SHAPES_C.x, z - SHAPES_C.z) < 6) continue;
      if (z > 15 && Math.abs(x) < 10) continue;
      if (i % 5 === 0) bush(b, x, z, 0.7);
      else if (i % 11 === 0) rock(b, x, z, 0.6);
      else flower(b, x, z, i, 1.3);
    }
    b.merge('kingdom', mats);
    // Flags flutter on the towers.
    towers.forEach(([x, z, h, , roof], i) => {
      const node = new TransformNode(`flag${i}`, scene);
      node.position.set(x, h + 2.6, z);
      const fb = new PropBatch(scene);
      fb.cyl('#FFFFFF', 0, 0.6, 0, 0.08, 0.08, 1.2, 6);
      fb.box(roof, 0.45, 1.0, 0, 0.8, 0.5, 0.05);
      fb.merge(`flagMesh${i}`, mats, { ao: false, parent: node });
      this.flags.push(node);
    });
    // Number stepping stones 1-10 along the path: tap one to hear it.
    for (let i = 0; i < 10; i++) {
      const n = i + 1;
      // A gentle arc between the stations, clear of the game cards at the bottom of the screen.
      const x = -6.75 + i * 1.5;
      const z = 4.9 - Math.abs(x) * 0.12;
      const stone = createPlane(scene, `stone${n}`, 1.3);
      const m = new StandardMaterial(`stoneMat${n}`, scene);
      m.diffuseTexture = this.glyph(String(n), ['#FF5D73', '#FF9F1C', '#FFC233', '#2EC27E', '#3A86FF', '#9B5DE5', '#FF7EB6', '#06B6D4', '#8BC34A', '#FF8A65'][i]);
      m.emissiveColor = new Color3(0.35, 0.35, 0.35);
      stone.material = m;
      stone.rotation.x = Math.PI / 2;
      stone.position.set(x, 0.08, z);
      stone.metadata = { stone: n };
      stone.isPickable = true;
      this.stones.push({ mesh: stone, n, hop: 0, base: 0.08 });
    }
    // Big station targets for the menu view.
    const stations: [GameId, Vector3, number][] = [
      ['count', COUNT_C.add(new Vector3(0, 1.4, 0)), 8],
      ['shapes', SHAPES_C.add(new Vector3(0, 1.6, 0)), 8],
      ['pop', POP_C.add(new Vector3(0, 2.4, 1.5)), 8],
    ];
    for (const [id, p, d] of stations) {
      const node = new TransformNode(`station_${id}`, scene);
      node.position.copyFrom(p);
      const proxy = pickProxy(scene, `stationPick_${id}`, d, node);
      proxy.metadata = { station: id };
      this.stationProxies.push(proxy);
    }
    // A few idle bubbles always drift up from the fountain.
    for (let i = 0; i < 4; i++) this.bubbles.push(this.makeBubble(0, POP_C.x - 1.5 + i, 2.5 + i * 0.8, POP_C.z + 2.2, true));
    this.addClouds(6);
  }

  private buildCast(buddy: HeroId): void {
    const { scene, mats, low } = this.stage;
    const momo = buildCreature(scene, mats, 'dragon', !low, 1.25);
    this.momo = this.actor(momo, COUNT_C.x + 0.2, 0, COUNT_C.z + 1.6);
    const mp = pickProxy(scene, 'pickMomo', 2.6, momo.root, 1.1);
    mp.metadata = { actor: 'momo' };
    this.setBuddy(buddy);
  }

  // ------------------------------------------------------------- Feed Momo

  private buildCount(): void {
    const { scene, mats } = this.stage;
    this.plate = new TransformNode('plate', scene);
    this.plate.position.set(COUNT_C.x + 0.2, 0.62, COUNT_C.z - 0.2);
    const pb = new PropBatch(scene);
    pb.cyl('#FFFFFF', 0, 0, 0, 2.2, 1.8, 0.12, 28);
    pb.torus('#FF9CBC', 0, 0.06, 0, 2.05, 0.08, 28);
    pb.merge('plateMesh', mats, { ao: false, parent: this.plate });
    const frost = ['#FF9CBC', '#FFFFFF', '#C9B5FF', '#B8F2A0', '#FFE38A'];
    for (let i = 0; i < 10; i++) {
      const node = new TransformNode(`cupcake${i}`, scene);
      const cb = new PropBatch(scene);
      cb.cyl(['#FF5D73', '#3A86FF', '#FFC233', '#2EC27E', '#9B5DE5'][i % 5], 0, 0.18, 0, 0.56, 0.42, 0.36, 12);
      cb.ball(frost[i % frost.length], 0, 0.42, 0, 0.62, 0.42, 0.62, 12);
      cb.ball(frost[(i + 2) % frost.length], 0, 0.58, 0, 0.38, 0.3, 0.38, 10);
      cb.ball('#FF2E4D', 0, 0.76, 0, 0.16, 0.16, 0.16, 8);
      cb.merge(`cupcakeMesh${i}`, mats, { ao: false, parent: node });
      const row = Math.floor(i / 5);
      const col = i % 5;
      const slot = new Vector3(COUNT_C.x - 2.2 + col * 1.1, 0.62, COUNT_C.z - 2.6 - row * 1.0 + (col % 2) * 0.1);
      node.position.copyFrom(slot);
      const proxy = pickProxy(scene, `cupcakePick${i}`, 1.15, node, 0.4);
      proxy.metadata = { cupcake: i };
      node.setEnabled(false);
      this.cupcakes.push({ node, slot, state: 'gone', t: 0, from: slot.clone(), to: slot.clone() });
    }
  }

  private plateSpot(i: number): Vector3 {
    const a = (i / 10) * Math.PI * 2 + 0.3;
    const r = i === 0 ? 0 : i < 7 ? 0.62 : 0.3;
    return this.plate.position.add(new Vector3(Math.cos(a) * r, 0.08 + (i >= 7 ? 0.5 : 0), Math.sin(a) * r * 0.8));
  }

  private fillTray(): void {
    this.onPlate = 0;
    this.cupcakes.forEach((c, i) => {
      c.node.setEnabled(true);
      c.node.scaling.setAll(0.01);
      c.node.position.copyFrom(c.slot);
      c.state = 'in';
      c.t = -i * 0.06;
    });
  }

  private async countQuestion(): Promise<void> {
    const token = this.roundToken;
    this.fillTray();
    const n = this.targets[this.q];
    if (!(await this.wait(500, token))) return;
    this.busy = false;
    void this.ctx.say(`count_${n}`);
  }

  private async tapCupcake(c: Cupcake): Promise<void> {
    if (this.busy || c.state !== 'tray') return;
    const n = this.targets[this.q];
    if (this.onPlate >= n) return;
    const token = this.roundToken;
    this.onPlate++;
    c.state = 'fly';
    c.t = 0;
    c.from = c.node.position.clone();
    c.to = this.plateSpot(this.onPlate - 1);
    this.ctx.sfx('pop');
    this.ctx.bigNumber(this.onPlate, '#FF7EB6');
    this.momo.anim.play('hop');
    this.stage.particles.burst('sparkle', c.to.add(new Vector3(0, 0.6, 0)), 10, '#FFFFFF', '#FF9CBC');
    if (this.onPlate < n) {
      void this.ctx.say(`num_${this.onPlate}`);
      return;
    }
    this.busy = true;
    await this.ctx.say(`num_${this.onPlate}`);
    if (token !== this.roundToken) return;
    // Momo munches them up, one by one.
    this.momo.anim.play('celebrate', 1.6);
    const plated = this.cupcakes.filter((cc) => cc.state === 'plate' || cc.state === 'fly');
    for (const cc of plated) {
      if (token !== this.roundToken) return;
      cc.state = 'eat';
      cc.t = 0;
      cc.from = cc.node.position.clone();
      this.ctx.sfx('munch');
      await this.wait(260, token);
    }
    this.firstTry++;
    this.stage.particles.burst('confetti', this.momo.rig.root.position.add(new Vector3(0, 2.4, -0.6)), 40, '#FF7EB6', '#FFD23F');
    await this.ctx.say('momo_yum');
    if (token !== this.roundToken) return;
    await this.ctx.praise();
    if (token !== this.roundToken) return;
    this.q++;
    if (this.q >= this.targets.length) return this.finish('count');
    void this.countQuestion();
  }

  // ------------------------------------------------------------- Shape Sort

  private buildSorter(): void {
    const { scene, mats } = this.stage;
    this.sorter = new TransformNode('sorter', scene);
    this.sorter.position.copyFrom(SHAPES_C);
    const sb = new PropBatch(scene);
    sb.box('#FFD23F', 0, 0.7, 0, 7.4, 1.4, 3);
    sb.box('#FF9F1C', 0, 1.45, 0, 7.6, 0.12, 3.2);
    for (const x of [-3.4, 3.4]) sb.cyl('#FF5D73', x, 0.7, -1.5, 0.5, 0.5, 1.4, 12);
    sb.merge('sorterBox', mats, { parent: this.sorter });
  }

  private makeHoles(shapes: PuffyShape[]): void {
    this.holes.forEach((h) => h.node.dispose());
    this.holes = shapes.map((shape, i) => {
      const node = new TransformNode(`hole_${shape}`, this.scene);
      node.position.set(SHAPES_C.x - 2.4 + i * 2.4, 1.53, SHAPES_C.z - 0.1);
      const mesh = createShapeMesh(`holeMesh_${shape}`, this.scene, shape, 0.02);
      mesh.material = this.stage.mats.color('#5A3A86', { emissive: 0.05 });
      mesh.scaling.setAll(1.5);
      mesh.rotation.x = Math.PI / 2;
      mesh.parent = node;
      mesh.isPickable = false;
      const rim = createShapeMesh(`holeRim_${shape}`, this.scene, shape, 0.03);
      rim.material = this.stage.mats.color('#FFFFFF', { emissive: 0.3 });
      rim.scaling.setAll(1.72);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = -0.01;
      rim.parent = node;
      rim.isPickable = false;
      const proxy = pickProxy(this.scene, `holePick_${shape}`, 2.1, node, 0.1);
      proxy.scaling.y = 0.5;
      proxy.metadata = { hole: shape };
      return { shape, node, mesh, wobble: 0, hint: 0 };
    });
  }

  private async shapeQuestion(): Promise<void> {
    const token = this.roundToken;
    const pool = shapePool(this.ctx.roundsDone('shapes'));
    const target = this.shapeQueue[this.q];
    this.misses = 0;
    const others = shuffle(pool.filter((s) => s !== target), this.rng).slice(0, 2);
    this.makeHoles(shuffle([target, ...others], this.rng));
    const colour = SHAPE_COLOURS[Math.floor(this.rng() * SHAPE_COLOURS.length)];
    this.piece?.node.dispose();
    const node = new TransformNode('piece', this.scene);
    // Floats in front of (and below) the holes so it never hides one.
    const home = new Vector3(SHAPES_C.x, 2.5, SHAPES_C.z - 3.7);
    node.position.set(home.x, 7, home.z);
    const mesh = createShapeMesh(`pieceMesh_${target}`, this.scene, target, 0.22);
    const mat = new StandardMaterial(`pieceMat_${target}`, this.scene);
    mat.diffuseColor = Color3.FromHexString(COLOUR_WORDS[colour].hex);
    mat.emissiveColor = Color3.FromHexString(COLOUR_WORDS[colour].hex).scale(0.28);
    mat.specularColor = new Color3(0.6, 0.6, 0.6);
    mat.specularPower = 40;
    mesh.material = mat;
    mesh.scaling.setAll(1.25);
    mesh.parent = node;
    mesh.isPickable = false;
    if (this.stage.shadows) this.stage.shadows.addShadowCaster(mesh, false);
    const proxy = pickProxy(this.scene, 'piecePick', 2.2, node);
    proxy.metadata = { piece: true };
    this.piece = { node, mesh, shape: target, colour, home, state: 'in', t: 0, drop: home.clone(), wobble: 0 };
    this.ctx.sfx('whoosh');
    if (!(await this.wait(700, token))) return;
    // Children may answer while the prompt is still being spoken.
    this.busy = false;
    void this.ctx.say([`shape_${target}`, `col_${colour}`], 0.2);
  }

  private async tryHole(h: Hole): Promise<void> {
    const p = this.piece;
    // A hole works even while the piece is still dropping in: never ignore a child's tap.
    if (this.busy || !p || p.state === 'drop') return;
    const token = this.roundToken;
    if (h.shape === p.shape) {
      this.busy = true;
      if (this.misses === 0) this.firstTry++;
      p.state = 'drop';
      p.t = 0;
      p.drop = h.node.position.clone();
      p.home = p.node.position.clone();
      this.ctx.sfx('chime');
      this.buddy.anim.play('celebrate', 1.2);
      this.momo.anim.play('hop');
      this.stage.particles.burst('sparkle', h.node.position.add(new Vector3(0, 0.6, -0.4)), 18, '#FFFFFF', COLOUR_WORDS[p.colour].hex);
      await this.ctx.say(`shape_${p.shape}`);
      if (token !== this.roundToken) return;
      await this.ctx.praise();
      if (token !== this.roundToken) return;
      this.q++;
      if (this.q >= this.shapeQueue.length) return this.finish('shapes');
      void this.shapeQuestion();
    } else {
      this.misses++;
      h.wobble = 1;
      p.wobble = 1;
      if (p.state === 'drag' || p.state === 'idle') p.state = 'back';
      this.ctx.sfx('soft');
      if (this.misses >= 2) this.holes.find((x) => x.shape === p.shape)!.hint = 4;
      await this.ctx.say('shapes_hint');
      if (token === this.roundToken && this.misses >= 1) void this.ctx.say(`shape_${p.shape}`);
    }
  }

  // ------------------------------------------------------------- Number Bubbles

  private makeBubble(n: number, x: number, y: number, z: number, decor = false): Bubble {
    const root = new TransformNode(`bubble_${n}_${Math.random().toString(36).slice(2, 6)}`, this.scene);
    root.position.set(x, decor ? 1.6 : 0.6, z);
    const body = createSphere(this.scene, 'bubbleBody', decor ? 0.7 : 1.9);
    const mat = new StandardMaterial('bubbleMat', this.scene);
    const tint = Color3.FromHexString(BUBBLE_TINTS[Math.floor(Math.random() * BUBBLE_TINTS.length)]);
    mat.diffuseColor = tint;
    mat.emissiveColor = tint.scale(0.35);
    mat.specularColor = new Color3(1, 1, 1);
    mat.specularPower = 90;
    mat.alpha = decor ? 0.45 : 0.62;
    body.material = mat;
    body.parent = root;
    body.isPickable = !decor;
    if (!decor) {
      body.metadata = { bubble: n };
      const label = this.glyphPlane(String(n), 1.35);
      label.parent = root;
      label.position.z = -1.0;
    }
    return { n, root, body, x, y, phase: Math.random() * 6, state: decor ? 'float' : 'rise', t: 0, wobble: 0, hint: 0 };
  }

  private clearBubbles(): void {
    this.bubbles = this.bubbles.filter((b) => {
      if (b.n === 0) return true;
      b.root.dispose();
      return false;
    });
  }

  private async popQuestionStart(): Promise<void> {
    const token = this.roundToken;
    this.clearBubbles();
    const done = this.ctx.roundsDone('pop');
    const { target, choices } = popQuestion(done, this.rng, this.targets);
    this.targets.push(target);
    this.popTarget = target;
    this.misses = 0;
    const xs = choices.length === 3 ? [-3, 0, 3] : [-4.2, -1.4, 1.4, 4.2];
    choices.forEach((n, i) => {
      const b = this.makeBubble(n, POP_C.x + xs[i], 2.6 + (i % 2) * 1.3, POP_C.z + 1.2, false);
      b.t = -i * 0.15;
      this.bubbles.push(b);
    });
    this.ctx.sfx('whoosh');
    if (!(await this.wait(900, token))) return;
    this.busy = false;
    void this.ctx.say(['pop_prompt', `num_${target}`], 0.1);
  }

  private async tapBubble(b: Bubble): Promise<void> {
    if (this.busy || b.state !== 'float') return;
    const token = this.roundToken;
    if (b.n === this.popTarget) {
      this.busy = true;
      if (this.misses === 0) this.firstTry++;
      b.state = 'pop';
      b.t = 0;
      this.ctx.sfx('pop');
      this.stage.particles.burst('splash', b.root.position.clone(), 26, '#FFFFFF', '#7FD8FF');
      this.stage.particles.burst('sparkle', b.root.position.clone(), 16, '#FFFFFF', '#FFE066');
      this.ctx.bigNumber(b.n, '#3A86FF');
      this.buddy.anim.play('celebrate', 1.2);
      await this.ctx.say(`num_${b.n}`);
      if (token !== this.roundToken) return;
      await this.ctx.praise();
      if (token !== this.roundToken) return;
      this.q++;
      if (this.q >= this.total) return this.finish('pop');
      void this.popQuestionStart();
    } else {
      this.misses++;
      b.wobble = 1;
      this.ctx.sfx('soft');
      const target = this.bubbles.find((x) => x.n === this.popTarget);
      if (this.misses >= 2 && target) target.hint = 4;
      await this.ctx.say('try_again');
      if (token === this.roundToken) void this.ctx.say(['pop_prompt', `num_${this.popTarget}`], 0.1);
    }
  }

  // ------------------------------------------------------------- modes

  async enter(first: boolean): Promise<void> {
    this.setMode('menu');
    this.setCamera({ pos: new Vector3(0, 22, -38), target: new Vector3(0, 0, 6) });
    this.flyTo(SHOTS.menu, 2.2);
    this.momo.anim.play('wave', 1.6);
    this.buddy.anim.play('hop');
    await new Promise((r) => setTimeout(r, 900));
    await this.ctx.say(first ? ['numbers_intro', 'numbers_menu'] : ['numbers_menu'], 0.3);
  }

  setMode(mode: string): void {
    super.setMode(mode);
    this.stationProxies.forEach((p) => (p.isPickable = mode === 'menu'));
    this.momo.home.copyFrom(mode === 'menu' ? new Vector3(-5.2, 0, 1.4) : mode === 'count' ? new Vector3(COUNT_C.x + 0.2, 0, COUNT_C.z + 1.6) : mode === 'shapes' ? new Vector3(4.6, 0, 9.4) : new Vector3(13.6, 0, 2.6));
  }

  protected clearGame(): void {
    this.cupcakes.forEach((c) => {
      c.state = 'gone';
      c.node.setEnabled(false);
    });
    this.holes.forEach((h) => h.node.dispose());
    this.holes = [];
    this.piece?.node.dispose();
    this.piece = null;
    this.clearBubbles();
  }

  async startGame(game: GameId): Promise<void> {
    if (game !== 'count' && game !== 'shapes' && game !== 'pop') return;
    this.setMode(game);
    this.busy = true;
    const token = this.roundToken;
    this.q = 0;
    this.firstTry = 0;
    this.targets = [];
    if (!(await this.wait(1000, token))) return;
    const done = this.ctx.roundsDone(game);
    if (game === 'count') {
      this.targets = countTargets(done, this.rng);
      this.total = this.targets.length;
      await this.ctx.say('count_intro');
      if (token === this.roundToken) void this.countQuestion();
    } else if (game === 'shapes') {
      const pool = shapePool(done);
      this.shapeQueue = shuffle([...pool, ...pool], this.rng).slice(0, 5);
      this.total = this.shapeQueue.length;
      await this.ctx.say('shapes_intro');
      if (token === this.roundToken) void this.shapeQuestion();
    } else {
      this.total = 5;
      await this.ctx.say('pop_intro');
      if (token === this.roundToken) void this.popQuestionStart();
    }
  }

  private finish(game: GameId): void {
    const stars = starsFor(this.firstTry, this.total);
    this.ctx.sfx('celebrate');
    this.stage.particles.confetti(this.shot(game).target.add(new Vector3(0, 1.5, -1)));
    this.buddy.anim.play('celebrate', 2);
    this.momo.anim.play('celebrate', 2);
    this.ctx.roundDone(game, stars);
  }

  repeatPrompt(): void {
    if (this.mode === 'menu') void this.ctx.say('numbers_menu');
    else if (this.mode === 'count' && this.targets[this.q]) void this.ctx.say(`count_${this.targets[this.q]}`);
    else if (this.mode === 'shapes' && this.piece) void this.ctx.say([`shape_${this.piece.shape}`, `col_${this.piece.colour}`], 0.2);
    else if (this.mode === 'pop' && this.popTarget) void this.ctx.say(['pop_prompt', `num_${this.popTarget}`], 0.1);
  }

  // ------------------------------------------------------------- input

  protected onTap(x: number, y: number): void {
    if (this.cam) return;
    // In Shape Sort a hole wins over the floating piece, so every hole can always be tapped.
    const holeHit = this.mode === 'shapes' ? this.scene.pick(x, y, (mm) => mm.isPickable && mm.isEnabled() && !!mm.metadata?.hole) : null;
    const hit = holeHit?.hit ? holeHit : this.pick(x, y);
    const m = hit?.pickedMesh as Mesh | undefined;
    const meta = m?.metadata;
    if (!meta) return;
    if (meta.station && this.mode === 'menu') {
      this.ctx.sfx('whoosh');
      void this.startGame(meta.station as GameId);
    } else if (meta.cupcake !== undefined && this.mode === 'count') {
      void this.tapCupcake(this.cupcakes[meta.cupcake as number]);
    } else if (meta.hole && this.mode === 'shapes') {
      void this.tryHole(this.holes.find((h) => h.shape === meta.hole)!);
    } else if (meta.piece && this.mode === 'shapes' && this.piece && !this.busy) {
      this.piece.wobble = 1;
      this.ctx.sfx('boing');
      void this.ctx.say([`shape_${this.piece.shape}`, `col_${this.piece.colour}`], 0.2);
    } else if (meta.bubble !== undefined && this.mode === 'pop') {
      const b = this.bubbles.find((bb) => bb.body === m);
      if (b) void this.tapBubble(b);
    } else if (meta.stone) {
      const s = this.stones.find((st) => st.n === meta.stone)!;
      s.hop = 1;
      this.ctx.sfx('chime');
      this.ctx.bigNumber(s.n, '#9B5DE5');
      void this.ctx.say(`num_${s.n}`);
    } else if (meta.actor === 'momo') {
      this.momo.anim.play(Math.random() > 0.5 ? 'wave' : 'celebrate', 1.3);
      this.ctx.sfx('boing');
      this.stage.particles.burst('sparkle', this.momo.rig.root.position.add(new Vector3(0, 2.2, 0)), 14, '#FFFFFF', '#6EDCB0');
      if (this.mode === 'menu') void this.ctx.say('momo_hello');
    } else if (meta.actor === 'buddy') {
      this.buddy.anim.play(Math.random() > 0.5 ? 'wave' : 'celebrate', 1.3);
      this.ctx.sfx('boing');
    }
  }

  private dragging = false;

  protected onDown(x: number, y: number): void {
    if (this.mode !== 'shapes' || this.busy || !this.piece || this.piece.state === 'drop' || this.piece.state === 'in') return;
    const meta = this.pick(x, y)?.pickedMesh?.metadata;
    if (meta?.piece) this.dragging = true;
  }

  protected onMove(x: number, y: number): void {
    if (!this.dragging || !this.piece) return;
    this.piece.state = 'drag';
    const ray = this.scene.createPickingRay(x, y, null, this.stage.camera);
    const d = ray.intersectsPlane(this.dragPlane);
    if (d !== null) {
      const p = ray.origin.add(ray.direction.scale(d));
      this.piece.node.position.set(clamp(p.x, SHAPES_C.x - 4.5, SHAPES_C.x + 4.5), 2.2, clamp(p.z, SHAPES_C.z - 4, SHAPES_C.z + 1.5));
    }
  }

  protected onUp(_x: number, _y: number, drag: boolean): void {
    const p = this.piece;
    const was = this.dragging;
    this.dragging = false;
    if (!was || !p || !drag || p.state !== 'drag') return;
    let best: Hole | null = null;
    let bd = 1.6;
    for (const h of this.holes) {
      const d = Math.hypot(h.node.position.x - p.node.position.x, h.node.position.z - p.node.position.z);
      if (d < bd) {
        bd = d;
        best = h;
      }
    }
    if (best) void this.tryHole(best);
    else p.state = 'back';
  }

  // ------------------------------------------------------------- frame

  protected update(dt: number): void {
    const t = this.time;
    // Flags flutter; stepping stones hop when tapped.
    this.flags.forEach((f, i) => (f.rotation.y = Math.sin(t * 2 + i) * 0.35));
    for (const s of this.stones) {
      s.hop = Math.max(0, s.hop - dt * 2);
      s.mesh.position.y = s.base + Math.sin((1 - s.hop) * Math.PI) * (s.hop > 0 ? 0.5 : 0);
      s.mesh.rotation.y = s.hop > 0 ? (1 - s.hop) * Math.PI * 2 : 0;
    }
    // Cupcakes pop onto the tray, fly to the plate, get munched.
    for (const c of this.cupcakes) {
      c.t += dt;
      const p = c.node.position;
      if (c.state === 'in') {
        const k = this.k(c.t, 0.45);
        c.node.scaling.setAll(Math.max(0.01, easeOutBack(k)));
        if (k >= 1) c.state = 'tray';
      } else if (c.state === 'tray') {
        c.node.scaling.setAll(1 + Math.sin(t * 3 + c.slot.x * 2) * 0.03);
      } else if (c.state === 'fly') {
        const k = this.k(c.t, 0.5);
        Vector3.LerpToRef(c.from, c.to, k, p);
        p.y += Math.sin(k * Math.PI) * 1.6;
        c.node.rotation.y = k * Math.PI * 2;
        if (k >= 1) c.state = 'plate';
      } else if (c.state === 'eat') {
        const mouth = this.momo.rig.head.getAbsolutePosition().add(new Vector3(0, 0.3, -0.5));
        const k = this.k(c.t, 0.35);
        Vector3.LerpToRef(c.from, mouth, k, p);
        c.node.scaling.setAll(Math.max(0.01, 1 - k));
        if (k >= 1) {
          c.state = 'gone';
          c.node.setEnabled(false);
        }
      }
    }
    // Shape piece drops in, floats, follows the finger or falls into its hole.
    const pc = this.piece;
    if (pc) {
      pc.t += dt;
      pc.wobble = Math.max(0, pc.wobble - dt * 1.5);
      const p = pc.node.position;
      if (pc.state === 'in') {
        const k = this.k(pc.t, 0.8);
        p.y = 7 + (pc.home.y - 7) * easeOutBack(k);
        if (k >= 1) pc.state = 'idle';
      } else if (pc.state === 'idle') {
        p.y = pc.home.y + Math.sin(t * 2) * 0.12;
        p.x = damp(p.x, pc.home.x, 8, dt);
        p.z = damp(p.z, pc.home.z, 8, dt);
      } else if (pc.state === 'back') {
        p.x = damp(p.x, pc.home.x, 8, dt);
        p.y = damp(p.y, pc.home.y, 8, dt);
        p.z = damp(p.z, pc.home.z, 8, dt);
        if (Vector3.Distance(p, pc.home) < 0.06) pc.state = 'idle';
      } else if (pc.state === 'drop') {
        const k = this.k(pc.t, 0.9);
        const above = pc.drop.add(new Vector3(0, 1.4, 0));
        if (k < 0.5) Vector3.LerpToRef(pc.home, above, k * 2, p);
        else Vector3.LerpToRef(above, pc.drop.add(new Vector3(0, -1.2, 0)), (k - 0.5) * 2, p);
        pc.mesh.rotation.x = damp(pc.mesh.rotation.x, Math.PI / 2, 10, dt);
        pc.mesh.scaling.setAll(1.25 * (1 - Math.max(0, k - 0.7)));
      }
      if (pc.state !== 'drop') {
        pc.mesh.rotation.y = Math.sin(t * 1.4) * 0.35;
        pc.mesh.rotation.z = Math.sin(t * 22) * pc.wobble * 0.3;
        pc.mesh.rotation.x = pc.state === 'drag' ? 0.9 : 0.15;
      }
    }
    for (const h of this.holes) {
      h.wobble = Math.max(0, h.wobble - dt * 1.6);
      h.hint = Math.max(0, h.hint - dt);
      h.node.rotation.y = Math.sin(t * 24) * h.wobble * 0.15;
      h.node.scaling.setAll(1 + (h.hint > 0 ? Math.abs(Math.sin(t * 6)) * 0.14 : 0));
    }
    // Bubbles rise, bob, wobble when wrong, glow as a hint and pop.
    for (const b of this.bubbles) {
      b.t += dt;
      b.wobble = Math.max(0, b.wobble - dt * 1.5);
      b.hint = Math.max(0, b.hint - dt);
      const p = b.root.position;
      if (b.n === 0) {
        // Decorative bubbles loop up out of the fountain.
        p.y += dt * (0.6 + (b.phase % 1) * 0.4);
        p.x = b.x + Math.sin(t * 1.3 + b.phase) * 0.4;
        if (p.y > 9) p.y = 1.6;
        continue;
      }
      if (b.state === 'rise') {
        const k = this.k(b.t, 1.1);
        p.y = 0.6 + (b.y - 0.6) * easeOutBack(Math.max(0, k));
        if (k >= 1) b.state = 'float';
      } else if (b.state === 'float') {
        p.y = b.y + Math.sin(t * 1.4 + b.phase) * 0.22;
        p.x = b.x + Math.sin(t * 0.8 + b.phase) * 0.12;
      } else if (b.state === 'pop') {
        const k = this.k(b.t, 0.18);
        b.root.scaling.setAll(1 + k * 0.6);
        if (k >= 1) b.root.setEnabled(false);
        continue;
      }
      b.root.rotation.z = Math.sin(t * 20) * b.wobble * 0.25;
      b.root.scaling.setAll(1 + (b.hint > 0 ? Math.abs(Math.sin(t * 6)) * 0.14 : 0) + Math.sin(t * 3 + b.phase) * 0.02);
    }
    // A soft sparkle drifts over the castle now and then.
    this.sparkleT -= dt;
    if (this.sparkleT <= 0 && this.mode === 'menu') {
      this.sparkleT = 2.2;
      this.stage.particles.burst('sparkle', new Vector3((this.rng() - 0.5) * 14, 8 + this.rng() * 4, 18), 6, '#FFFFFF', '#FFE38A');
    }
  }

  // ------------------------------------------------------------- tests

  debug(): { mode: string; target: string | number | null; q: number; onPlate: number; busy: boolean; piece: string | null; items: { id: string; x: number; y: number }[] } {
    const items: { id: string; x: number; y: number }[] = [];
    if (this.mode === 'menu') this.stationProxies.forEach((p) => items.push({ id: p.metadata.station, ...projectToScreen(this.scene, p.getAbsolutePosition()) }));
    if (this.mode === 'count') this.cupcakes.forEach((c, i) => c.state === 'tray' && items.push({ id: `c${i}`, ...projectToScreen(this.scene, c.node.position.add(new Vector3(0, 0.4, 0))) }));
    if (this.mode === 'shapes') {
      this.holes.forEach((h) => items.push({ id: `hole_${h.shape}`, ...projectToScreen(this.scene, h.node.position) }));
      if (this.piece) items.push({ id: 'piece', ...projectToScreen(this.scene, this.piece.node.position) });
    }
    if (this.mode === 'pop') this.bubbles.filter((b) => b.n && b.state === 'float').forEach((b) => items.push({ id: `n${b.n}`, ...projectToScreen(this.scene, b.root.position) }));
    this.stones.forEach((s) => items.push({ id: `stone${s.n}`, ...projectToScreen(this.scene, s.mesh.position) }));
    const target = this.mode === 'count' ? this.targets[this.q] ?? null : this.mode === 'shapes' ? this.piece?.shape ?? null : this.mode === 'pop' ? this.popTarget : null;
    return { mode: this.mode, target, q: this.q, onPlate: this.onPlate, busy: this.busy, piece: this.piece?.state ?? null, items };
  }
}

function createPlane(scene: Scene, name: string, size: number): Mesh {
  return CreatePlane(name, { size }, scene);
}

function createSphere(scene: Scene, name: string, d: number): Mesh {
  return CreateSphere(name, { diameter: d, segments: 18 }, scene);
}
