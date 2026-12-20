/**
 * Little Town: role-play corners where the child looks after others.
 *  - Pet Doctor (vet): each animal patient has one ailment; pick the right tool.
 *  - Brush Teeth (teeth): scrub the sugar bugs off a big toy mouth, then rinse.
 *  - Bake a Cake (bake): add ingredients in order, stir, bake, count strawberries.
 *  - Bedtime (bed): bath, pyjamas, teeth, story, lights off.
 * Wrong taps get a soft sound, a glow on the right thing and the prompt again;
 * nothing is ever lost.
 */
import type { HeroId } from '../../core/types';
import { Color3, Mesh, TransformNode, Vector3 } from '../../engine/babylon';
import type { EngineHost } from '../../engine/EngineHost';
import { clamp, easeInOut } from '../../utilities/math';
import { projectToScreen } from '../hub/HubScene';
import type { GameId } from '../store/progress';
import { BaseWorld, shuffle, starsFor, type Actor, type CamShot, type WorldHost } from '../worlds/BaseWorld';
import { buildCreature, type CreatureKind } from '../worlds/creatures';
import { flower, islandGround, pickProxy, PropBatch, tree } from '../worlds/kit';

export const TOWN_GAMES = ['vet', 'teeth', 'bake', 'bed'] as const;
export type TownGame = (typeof TOWN_GAMES)[number];

export type Ailment = 'hot' | 'knee' | 'cough';
export const AILMENT_TOOL: Record<Ailment, 'thermometer' | 'plaster' | 'medicine'> = { hot: 'thermometer', knee: 'plaster', cough: 'medicine' };
export const BAKE_STEPS = ['flour', 'egg', 'milk'] as const;
export const BED_STEPS = ['bath', 'pjs', 'teeth', 'book', 'lamp'] as const;
/** Strawberries counted onto the cake: 3 the first time, then 5. */
export const berryTarget = (roundsDone: number): number => (roundsDone < 1 ? 3 : 5);
/** Sugar bugs in the mouth: 4 the first time, then 6. */
export const bugCount = (roundsDone: number): number => (roundsDone < 1 ? 4 : 6);

/** Three patients, each with a different ailment, in a shuffled order. */
export function vetPatients(r: () => number): { kind: CreatureKind; ailment: Ailment }[] {
  const kinds = shuffle<CreatureKind>(['monkey', 'zebra', 'hippo', 'lion', 'giraffe', 'frog'], r).slice(0, 3);
  const ails = shuffle<Ailment>(['hot', 'knee', 'cough'], r);
  return kinds.map((kind, i) => ({ kind, ailment: ails[i] }));
}

const VET_C = new Vector3(-11, 0, 4);
const TEETH_C = new Vector3(-3.7, 0, 8);
const BAKE_C = new Vector3(3.7, 0, 8);
const BED_C = new Vector3(11, 0, 4);
const CENTRES: Record<TownGame, Vector3> = { vet: VET_C, teeth: TEETH_C, bake: BAKE_C, bed: BED_C };

const gameShot = (c: Vector3): CamShot => ({ pos: c.add(new Vector3(0, 4.6, -7.2)), target: c.add(new Vector3(0, 1.3, 0.4)) });
const SHOTS: Record<string, CamShot> = {
  menu: { pos: new Vector3(0, 10, -16), target: new Vector3(0, 1.6, 5) },
  vet: gameShot(VET_C),
  teeth: gameShot(TEETH_C),
  bake: gameShot(BAKE_C),
  bed: gameShot(BED_C),
};

interface Prop {
  id: string;
  node: TransformNode;
  proxy: Mesh;
  home: Vector3;
  hint: number;
  bounce: number;
  game: TownGame;
}

interface Tween {
  node: TransformNode;
  from: Vector3;
  to: Vector3;
  t: number;
  dur: number;
  arc: number;
  done?: () => void;
}

interface Bug {
  node: TransformNode;
  proxy: Mesh;
  hp: number;
  gone: boolean;
  phase: number;
}

const say = (keys: string | string[]): string[] => (Array.isArray(keys) ? keys : [keys]);

export class TownWorld extends BaseWorld {
  private props = new Map<string, Prop>();
  private stationProxies: Mesh[] = [];
  private tweens: Tween[] = [];
  private q = 0;
  private firstTry = 0;
  private misses = 0;
  /** The prop id the child should tap next (null while nothing is asked). */
  private target: string | null = null;
  private prompt: string[] = [];
  // vet
  private patients: { kind: CreatureKind; ailment: Ailment }[] = [];
  private patient: Actor | null = null;
  private symptom: TransformNode | null = null;
  private coughT = 0;
  // teeth
  private bugs: Bug[] = [];
  private brush: TransformNode | null = null;
  private brushing = false;
  private sparkleT = 0;
  // bake
  private stirs = 0;
  private cake: TransformNode | null = null;
  private berries: TransformNode[] = [];
  private berryGoal = 3;
  private bowlFill: TransformNode | null = null;
  // bed
  private night = 0;
  private nightTarget = 0;
  private stars: TransformNode | null = null;
  private bubbles: TransformNode | null = null;
  private lights: { l: { intensity: number }; base: number }[] = [];
  private skyDay = Color3.FromHexString('#9FDcFF');
  private skyNight = Color3.FromHexString('#2A2F6B');
  private doorGlow = 0;
  private smoke: TransformNode[] = [];

  protected buddySpots: Record<string, Vector3> = {
    menu: new Vector3(-1.6, 0, -0.6),
    vet: VET_C.add(new Vector3(2.9, 0, 0.6)),
    teeth: TEETH_C.add(new Vector3(-3.1, 0, 0.4)),
    bake: BAKE_C.add(new Vector3(-3.3, 0, -0.8)),
    bed: BED_C.add(new Vector3(-3, 0, -0.6)),
  };

  constructor(host: EngineHost, ctx: WorldHost, buddy: HeroId) {
    super(host, ctx, buddy, 'town', '#9FDCFF');
    this.scene.fogColor = Color3.FromHexString('#E6F6FF');
    this.lights = this.scene.lights.map((l) => ({ l, base: l.intensity }));
    this.buildWorld();
    this.setBuddy(buddy);
    this.stage.mats.freezeAll();
    this.setCamera(SHOTS.menu);
  }

  protected shot(mode: string): CamShot {
    return SHOTS[mode] ?? SHOTS.menu;
  }

  protected talker(): Actor | null {
    return this.buddy;
  }

  // ------------------------------------------------------------- scenery

  private house(b: PropBatch, x: number, z: number, wall: string, roof: string, w = 4, hgt = 3): void {
    b.box(wall, x, hgt / 2, z, w, hgt, 3.2);
    const r = b.cyl(roof, x, hgt + 0.9, z, 0, w * 1.05, 1.8, 4);
    r.rotation.y = Math.PI / 4;
    r.scaling.z = 0.8;
    b.box('#FFF6E0', x - w * 0.22, hgt * 0.55, z - 1.62, 0.9, 0.9, 0.06);
    b.box('#FFF6E0', x + w * 0.22, hgt * 0.55, z - 1.62, 0.9, 0.9, 0.06);
    b.box('#8A5A3A', x, 0.7, z - 1.62, 0.8, 1.4, 0.06);
  }

  /** A tappable prop: its own node, merged mesh and generous pick sphere. */
  private prop(game: TownGame, id: string, at: Vector3, pickD: number, build: (b: PropBatch) => void): Prop {
    const node = new TransformNode(`prop_${id}`, this.scene);
    node.position.copyFrom(at);
    const b = new PropBatch(this.scene);
    build(b);
    b.merge(`propMesh_${id}`, this.stage.mats, { ao: false, parent: node });
    const proxy = pickProxy(this.scene, `propPick_${id}`, pickD, node, 0.4);
    proxy.metadata = { prop: id, game };
    proxy.isPickable = false;
    const p: Prop = { id, node, proxy, home: at.clone(), hint: 0, bounce: 0, game };
    this.props.set(id, p);
    return p;
  }

  private buildWorld(): void {
    const { scene, mats } = this.stage;
    islandGround(scene, mats, 30, { grass: '#9EE07A', grass2: '#7FD06B' });
    const b = new PropBatch(scene);
    // Town square: a cobbled plaza and a ring road with zebra crossing.
    b.cyl('#F1E3C6', 0, 0.03, 4, 34, 34, 0.06, 40);
    b.torus('#6E7488', 0, 0.05, 4, 30, 1.6, 48);
    for (let i = 0; i < 5; i++) b.box('#FFFFFF', -0.9 + i * 0.45, 0.09, -11, 0.26, 0.02, 1.4);
    // Fountain.
    b.cyl('#BFC8DA', 0, 0.3, 3.2, 3.4, 3.6, 0.6, 24);
    b.cyl('#7FD8FF', 0, 0.62, 3.2, 3, 3, 0.06, 24);
    b.cyl('#BFC8DA', 0, 1.1, 3.2, 0.5, 0.7, 1.4, 12);
    // Shop fronts behind each corner.
    this.house(b, VET_C.x, VET_C.z + 4.2, '#FFFFFF', '#FF5D73', 5);
    b.box('#FF5D73', VET_C.x + 1.5, 2.55, VET_C.z + 2.56, 0.8, 0.26, 0.06);
    b.box('#FF5D73', VET_C.x + 1.5, 2.55, VET_C.z + 2.56, 0.26, 0.8, 0.06);
    this.house(b, TEETH_C.x, TEETH_C.z + 4.4, '#BDE9FF', '#3A86FF', 4.4);
    this.house(b, BAKE_C.x, BAKE_C.z + 4.4, '#FFE3B8', '#FF9F1C', 4.4);
    this.house(b, BED_C.x, BED_C.z + 4.2, '#E7DAFF', '#9B5DE5', 5);
    // Background houses and trees.
    const bg: [number, number, string, string][] = [[-20, 13, '#FFD6E0', '#E85D75'], [-7, 17, '#D9F5E1', '#2EC27E'], [7, 17, '#FFF0B8', '#E0A21C'], [20, 13, '#D6ECFF', '#3A86FF']];
    bg.forEach(([x, z, w, r]) => this.house(b, x, z, w, r, 4, 3.4));
    const trees: [number, number, number][] = [[-22, 4, 1.1], [22, 4, 1.1], [-16, -6, 0.9], [16, -6, 0.9], [-13, 15, 1], [13, 15, 1], [0, 18, 1.2]];
    trees.forEach(([x, z, s], i) => tree(b, x, z, s, i));
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4;
      const x = Math.cos(a) * (17 + (i % 3) * 2.5);
      const z = Math.sin(a) * 12 + 4;
      if (z > -2 && Math.abs(x) < 15) continue;
      flower(b, x, z, i, 1.1);
    }
    // Vet corner: clinic mat, cushion and the tool table.
    b.cyl('#BDEFD7', VET_C.x, 0.08, VET_C.z, 5.6, 5.6, 0.1, 28);
    b.cyl('#FF9EBB', VET_C.x, 0.25, VET_C.z + 0.6, 2, 2.2, 0.35, 20);
    b.box('#C48A50', VET_C.x, 0.55, VET_C.z - 1.9, 4.6, 0.12, 1.2);
    for (const dx of [-2, 2]) b.cyl('#8A5A3A', VET_C.x + dx, 0.25, VET_C.z - 1.9, 0.14, 0.14, 0.5, 6);
    // Teeth corner: big toy mouth on a stand.
    b.cyl('#BDE9FF', TEETH_C.x, 0.08, TEETH_C.z, 5.4, 5.4, 0.1, 28);
    b.box('#C48A50', TEETH_C.x, 0.5, TEETH_C.z + 0.6, 4.6, 1, 1.6);
    b.ball('#FF7E9E', TEETH_C.x, 2.1, TEETH_C.z + 0.8, 4.4, 2.6, 1.4, 24);
    b.ball('#8E2440', TEETH_C.x, 2.1, TEETH_C.z + 0.5, 3.6, 1.6, 0.8, 20);
    b.ball('#FF5C8A', TEETH_C.x, 1.75, TEETH_C.z + 0.25, 1.8, 0.5, 0.6, 14);
    for (let i = 0; i < 6; i++) {
      const x = TEETH_C.x - 1.25 + i * 0.5;
      b.box('#FFFFFF', x, 2.62, TEETH_C.z + 0.12, 0.44, 0.5, 0.3);
      b.box('#FFFFFF', x, 1.58, TEETH_C.z + 0.12, 0.44, 0.46, 0.3);
    }
    // Bake corner: kitchen table and an oven.
    b.cyl('#FFE3B8', BAKE_C.x, 0.08, BAKE_C.z, 5.4, 5.4, 0.1, 28);
    b.box('#E9B27A', BAKE_C.x - 0.4, 0.95, BAKE_C.z, 4.2, 0.16, 2);
    b.box('#FF5D73', BAKE_C.x - 0.4, 1.04, BAKE_C.z, 4.3, 0.02, 2.1);
    for (const dx of [-2.2, 1.4]) for (const dz of [-0.8, 0.8]) b.cyl('#8A5A3A', BAKE_C.x + dx, 0.45, BAKE_C.z + dz, 0.16, 0.16, 0.9, 6);
    // Bedroom corner: rug, bed, chair.
    b.cyl('#E7DAFF', BED_C.x, 0.08, BED_C.z, 6, 6, 0.1, 28);
    b.box('#8A5A3A', BED_C.x + 1.3, 0.45, BED_C.z + 1.4, 2.2, 0.5, 3.4);
    b.box('#FFFFFF', BED_C.x + 1.3, 0.8, BED_C.z + 1.4, 2, 0.3, 3.2);
    b.box('#9B5DE5', BED_C.x + 1.3, 0.98, BED_C.z + 1.0, 2.06, 0.12, 2.4);
    b.ball('#FFFFFF', BED_C.x + 1.3, 1.08, BED_C.z + 2.6, 1.3, 0.4, 0.7, 12);
    b.box('#8A5A3A', BED_C.x + 1.3, 1.2, BED_C.z + 3.1, 2.3, 1.5, 0.2);
    b.merge('town', mats);

    this.buildProps();

    // Big station targets for the menu.
    for (const g of TOWN_GAMES) {
      const node = new TransformNode(`station_${g}`, scene);
      node.position.copyFrom(CENTRES[g].add(new Vector3(0, 1.6, 0.6)));
      const proxy = pickProxy(scene, `stationPick_${g}`, 6.2, node);
      proxy.metadata = { station: g };
      this.stationProxies.push(proxy);
    }
    // Chimney smoke puffs.
    for (let i = 0; i < 4; i++) {
      const n = new TransformNode(`smoke${i}`, scene);
      const sb = new PropBatch(scene);
      sb.ball('#FFFFFF', 0, 0, 0, 0.8);
      sb.merge(`smokeMesh${i}`, mats, { ao: false, parent: n, emissive: 0.5 });
      this.smoke.push(n);
    }
    // Night sky stars (hidden by day).
    this.stars = new TransformNode('nightStars', scene);
    const st = new PropBatch(scene);
    for (let i = 0; i < 26; i++) st.ball(i % 4 ? '#FFF6B0' : '#FFFFFF', -26 + ((i * 37) % 52), 11 + ((i * 13) % 9), 26 + (i % 5) * 2, 0.35);
    st.ball('#FFF6B0', 9, 17, 30, 2.6);
    st.merge('starMesh', mats, { ao: false, parent: this.stars, emissive: 1 });
    this.stars.setEnabled(false);
    this.addClouds(5, 14);
  }

  private buildProps(): void {
    const V = VET_C;
    const t = V.add(new Vector3(0, 0.62, -1.9));
    this.prop('vet', 'thermometer', t.add(new Vector3(-1.5, 0, 0)), 1.6, (b) => {
      b.cyl('#FFFFFF', 0, 0.45, 0, 0.16, 0.16, 0.9, 10);
      b.cyl('#FF5D73', 0, 0.5, -0.06, 0.07, 0.07, 0.6, 8);
      b.ball('#FF5D73', 0, 0.05, 0, 0.26);
    }).node.rotation.z = 0.5;
    this.prop('vet', 'plaster', t, 1.6, (b) => {
      b.box('#FFC9A3', 0, 0.08, 0, 1, 0.08, 0.4);
      b.box('#FFE6D2', 0, 0.13, 0, 0.36, 0.02, 0.34);
      for (const dx of [-0.36, 0.36]) b.ball('#E9A77F', dx, 0.13, 0, 0.06);
    });
    this.prop('vet', 'medicine', t.add(new Vector3(1.5, 0, 0)), 1.6, (b) => {
      b.cyl('#9B5DE5', 0, 0.35, 0, 0.46, 0.5, 0.7, 14);
      b.cyl('#FFFFFF', 0, 0.78, 0, 0.3, 0.3, 0.18, 12);
      b.box('#FFFFFF', 0, 0.38, -0.24, 0.3, 0.3, 0.02);
    });

    const T = TEETH_C;
    this.prop('teeth', 'cup', T.add(new Vector3(2, 1.0, -0.2)), 1.6, (b) => {
      b.cyl('#3A86FF', 0, 0.35, 0, 0.6, 0.48, 0.7, 14);
      b.cyl('#7FD8FF', 0, 0.68, 0, 0.5, 0.5, 0.04, 14);
    });
    this.brush = new TransformNode('toothbrush', this.scene);
    const bb = new PropBatch(this.scene);
    bb.box('#2EC27E', 0, -0.55, 0, 0.16, 1.2, 0.12);
    bb.box('#FFFFFF', 0, 0.12, -0.05, 0.22, 0.4, 0.16);
    bb.ball('#7FD8FF', 0, 0.12, -0.16, 0.24, 0.34, 0.14, 8);
    bb.merge('toothbrushMesh', this.stage.mats, { ao: false, parent: this.brush });
    this.brush.position.copyFrom(T.add(new Vector3(-2, 1.4, -0.4)));

    const K = BAKE_C;
    const top = K.y + 1.05;
    this.prop('bake', 'bowl', new Vector3(K.x - 0.4, top, K.z - 0.1), 1.9, (b) => {
      b.ball('#FFFFFF', 0, 0.35, 0, 1.4, 0.8, 1.4, 18);
      b.cyl('#9FDCFF', 0, 0.62, 0, 1.3, 1.3, 0.05, 18);
      b.cyl('#C48A50', 0.3, 0.95, 0, 0.08, 0.08, 1, 6).rotation.z = -0.5;
    });
    this.bowlFill = new TransformNode('bowlFill', this.scene);
    const fb = new PropBatch(this.scene);
    fb.cyl('#FFF2C9', 0, 0, 0, 1.1, 1.1, 0.06, 16);
    fb.merge('bowlFillMesh', this.stage.mats, { ao: false, parent: this.bowlFill });
    this.bowlFill.position.set(K.x - 0.4, top + 0.42, K.z - 0.1);
    this.bowlFill.scaling.setAll(0.01);
    this.prop('bake', 'flour', new Vector3(K.x - 2.1, top, K.z - 0.5), 1.4, (b) => {
      b.ball('#F4ECDD', 0, 0.45, 0, 0.9, 1, 0.7, 12);
      b.ball('#FFFFFF', 0, 0.95, 0, 0.5, 0.2, 0.4, 8);
      b.box('#3A86FF', 0, 0.45, -0.34, 0.4, 0.3, 0.02);
    });
    this.prop('bake', 'egg', new Vector3(K.x - 1.25, top, K.z - 0.85), 1.3, (b) => {
      b.cyl('#D9B38C', 0, 0.08, 0, 0.9, 0.9, 0.12, 12);
      b.ball('#FFF6E8', -0.18, 0.3, 0, 0.32, 0.42, 0.32, 10);
      b.ball('#FFE9C8', 0.18, 0.3, 0.05, 0.32, 0.42, 0.32, 10);
    });
    this.prop('bake', 'milk', new Vector3(K.x + 0.75, top, K.z - 0.6), 1.4, (b) => {
      b.box('#FFFFFF', 0, 0.45, 0, 0.5, 0.9, 0.5);
      const r = b.cyl('#3A86FF', 0, 1.02, 0, 0, 0.72, 0.3, 4);
      r.rotation.y = Math.PI / 4;
      b.box('#3A86FF', 0, 0.45, -0.26, 0.3, 0.3, 0.02);
    });
    this.prop('bake', 'oven', K.add(new Vector3(2.6, 0, 0.6)), 2.6, (b) => {
      b.box('#E8EDF5', 0, 0.9, 0, 1.6, 1.8, 1.4);
      b.box('#2A2F45', 0, 0.75, -0.71, 1.1, 0.8, 0.04);
      b.box('#BFC8DA', 0, 1.3, -0.72, 1.0, 0.08, 0.06);
      for (const dx of [-0.45, 0, 0.45]) b.cyl('#FF5D73', dx, 1.62, -0.72, 0.18, 0.18, 0.06, 10).rotation.x = Math.PI / 2;
    });
    this.prop('bake', 'berries', new Vector3(K.x + 1.1, top, K.z + 0.45), 1.5, (b) => {
      b.cyl('#FFFFFF', 0, 0.12, 0, 1, 0.8, 0.24, 14);
      for (let i = 0; i < 6; i++) b.ball('#FF3355', Math.cos(i) * 0.25, 0.3 + (i % 2) * 0.08, Math.sin(i) * 0.25, 0.24, 0.28, 0.24, 8);
    });

    const B = BED_C;
    this.prop('bed', 'bath', B.add(new Vector3(-1.9, 0, 1.6)), 2.2, (b) => {
      b.ball('#FFFFFF', 0, 0.5, 0, 2.2, 1, 1.3, 18);
      b.cyl('#BDE9FF', 0, 0.82, 0, 1.9, 1.9, 0.06, 18).scaling.z = 0.55;
      for (const dx of [-0.8, 0.8]) b.ball('#FFD23F', dx, 0.05, 0, 0.25);
      b.ball('#FFD23F', 0.4, 0.98, 0, 0.28, 0.24, 0.3, 8);
    });
    this.prop('bed', 'pjs', B.add(new Vector3(-0.6, 0, -0.9)), 1.7, (b) => {
      b.box('#C48A50', 0, 0.35, 0, 0.9, 0.7, 0.9);
      b.box('#7FD8FF', 0, 0.78, 0, 0.8, 0.16, 0.7);
      for (let i = 0; i < 4; i++) b.ball('#FFFFFF', -0.25 + (i % 2) * 0.5, 0.87, -0.2 + Math.floor(i / 2) * 0.4, 0.1);
    });
    this.prop('bed', 'teeth', B.add(new Vector3(0.6, 0, -1.2)), 1.5, (b) => {
      b.cyl('#FF9EBB', 0, 0.3, 0, 0.5, 0.42, 0.6, 12);
      b.box('#2EC27E', 0.08, 0.75, 0, 0.1, 0.8, 0.1).rotation.z = -0.2;
      b.box('#3A86FF', -0.1, 0.72, 0, 0.1, 0.7, 0.1).rotation.z = 0.2;
    });
    this.prop('bed', 'book', B.add(new Vector3(1.3, 1.12, 0.6)), 1.6, (b) => {
      b.box('#FF5D73', 0, 0.05, 0, 0.9, 0.1, 0.7);
      b.box('#FFFFFF', 0, 0.12, 0, 0.84, 0.06, 0.64);
      b.ball('#FFD23F', 0, 0.16, 0, 0.3, 0.02, 0.3, 8);
    });
    this.prop('bed', 'lamp', B.add(new Vector3(3, 0, 2.4)), 1.9, (b) => {
      b.box('#8A5A3A', 0, 0.45, 0, 0.8, 0.9, 0.8);
      b.cyl('#BFC8DA', 0, 1.1, 0, 0.1, 0.1, 0.5, 6);
      b.cyl('#FFD23F', 0, 1.5, 0, 0.5, 0.9, 0.55, 14);
    });
    this.bubbles = new TransformNode('bathBubbles', this.scene);
    const bub = new PropBatch(this.scene);
    for (let i = 0; i < 9; i++) bub.ball('#FFFFFF', Math.cos(i * 1.3) * 0.8, 0.95 + (i % 3) * 0.15, Math.sin(i * 1.3) * 0.35, 0.36);
    bub.merge('bubblesMesh', this.stage.mats, { ao: false, parent: this.bubbles, emissive: 0.4 });
    this.bubbles.position.copyFrom(B.add(new Vector3(-1.9, 0, 1.6)));
    this.bubbles.setEnabled(false);
  }

  // ------------------------------------------------------------- helpers

  private ask(target: string | null, keys: string | string[]): void {
    this.target = target;
    this.prompt = say(keys);
    this.busy = false;
    void this.ctx.say(this.prompt, 0.2);
  }

  private tween(node: TransformNode, to: Vector3, dur: number, arc = 1.2, done?: () => void): void {
    this.tweens = this.tweens.filter((t) => t.node !== node);
    this.tweens.push({ node, from: node.position.clone(), to, t: 0, dur, arc, done });
  }

  private resetProps(): void {
    for (const p of this.props.values()) {
      p.node.position.copyFrom(p.home);
      p.node.setEnabled(true);
      p.node.scaling.setAll(1);
      p.hint = 0;
    }
    this.tweens = [];
  }

  /** A wrong tap: soft sound, the right thing glows, the prompt is repeated. */
  private async gentleMiss(p: Prop): Promise<void> {
    const token = this.roundToken;
    this.misses++;
    p.bounce = 1;
    this.ctx.sfx('soft');
    const right = this.target ? this.props.get(this.target) : null;
    if (right) right.hint = 4;
    await this.ctx.say('try_again');
    if (token === this.roundToken && this.target) void this.ctx.say(this.prompt, 0.2);
  }

  private celebrateAt(pos: Vector3, kind: 'sparkle' | 'confetti' = 'sparkle'): void {
    this.stage.particles.burst(kind, pos, kind === 'confetti' ? 30 : 16, '#FFFFFF', '#FFD23F');
  }

  // ------------------------------------------------------------- Pet Doctor

  private disposePatient(): void {
    if (this.patient) {
      this.actors = this.actors.filter((a) => a !== this.patient);
      this.patient.rig.root.dispose();
      this.patient = null;
    }
    this.symptom?.dispose();
    this.symptom = null;
  }

  private async vetQuestion(): Promise<void> {
    const token = this.roundToken;
    this.disposePatient();
    this.misses = 0;
    this.resetProps();
    const { kind, ailment } = this.patients[this.q];
    const rig = buildCreature(this.scene, this.stage.mats, kind, !this.stage.low, kind === 'giraffe' ? 0.85 : 1);
    this.patient = this.actor(rig, VET_C.x - 6, 0, VET_C.z + 0.6);
    this.patient.home.set(VET_C.x, 0.4, VET_C.z + 0.6);
    // A visible clue for each ailment.
    const s = new TransformNode('symptom', this.scene);
    const sb = new PropBatch(this.scene);
    if (ailment === 'hot') {
      // A little thought bubble with a red "hot" drop and rosy steam.
      sb.ball('#FFFFFF', 0, 0, 0, 0.8, 0.7, 0.2, 14);
      sb.ball('#FFFFFF', -0.45, -0.45, 0, 0.22, 0.22, 0.12, 8);
      sb.ball('#FF5D73', 0, -0.05, -0.12, 0.3, 0.4, 0.1, 10);
      sb.ball('#FF9EBB', -0.2, 0.18, -0.12, 0.12, 0.12, 0.08, 6);
      sb.ball('#FF9EBB', 0.2, 0.2, -0.12, 0.1, 0.1, 0.08, 6);
    } else if (ailment === 'knee') {
      sb.ball('#FF7E7E', 0, 0, 0, 0.36, 0.36, 0.1);
    } else {
      sb.ball('#DDE6F2', 0, 0, 0, 0.4);
      sb.ball('#DDE6F2', 0.3, 0.1, 0, 0.3);
    }
    sb.merge('symptomMesh', this.stage.mats, { ao: false, parent: s, emissive: 0.5 });
    s.parent = rig.root;
    s.position.set(ailment === 'knee' ? 0.3 : ailment === 'hot' ? 1.1 : 0.6, ailment === 'hot' ? 2.3 : ailment === 'knee' ? 0.45 : 1.3, -0.6);
    this.symptom = s;
    if (!(await this.wait(1600, token))) return;
    this.patient.anim.play('hop');
    this.ask(AILMENT_TOOL[ailment], this.q === 0 ? ['vet_intro', `vet_${ailment}`] : `vet_${ailment}`);
  }

  private async tapVet(p: Prop): Promise<void> {
    if (this.busy || !this.patient || !this.target) return;
    if (p.id !== this.target) return this.gentleMiss(p);
    const token = this.roundToken;
    this.busy = true;
    this.target = null;
    if (this.misses === 0) this.firstTry++;
    this.ctx.sfx('pop');
    const pat = this.patient;
    this.tween(p.node, pat.rig.root.position.add(new Vector3(0, 1.2, -0.9)), 0.7, 1.4, () => {
      this.ctx.sfx('chime');
      this.celebrateAt(pat.rig.root.position.add(new Vector3(0, 1.8, -0.6)));
      this.symptom?.dispose();
      this.symptom = null;
      pat.anim.play('celebrate', 1.6);
      this.buddy.anim.play('celebrate', 1.2);
    });
    if (!(await this.wait(1000, token))) return;
    await this.ctx.say('vet_better');
    if (token !== this.roundToken) return;
    pat.home.set(VET_C.x + 7, 0, VET_C.z - 1);
    this.q++;
    if (this.q >= this.patients.length) return this.finish('vet', this.patients.length);
    if (!(await this.wait(600, token))) return;
    void this.vetQuestion();
  }

  // ------------------------------------------------------------- Brush Teeth

  private clearBugs(): void {
    this.bugs.forEach((b) => b.node.dispose());
    this.bugs = [];
  }

  private spawnBugs(n: number): void {
    this.clearBugs();
    const spots = shuffle(
      Array.from({ length: 12 }, (_, i) => new Vector3(TEETH_C.x - 1.25 + (i % 6) * 0.5, i < 6 ? 2.62 : 1.58, TEETH_C.z - 0.1)),
      this.rng,
    ).slice(0, n);
    spots.forEach((at, i) => {
      const node = new TransformNode(`bug${i}`, this.scene);
      node.position.copyFrom(at);
      const b = new PropBatch(this.scene);
      b.ball('#7ED957', 0, 0, 0, 0.42, 0.36, 0.3, 10);
      for (const dx of [-0.08, 0.08]) {
        b.ball('#FFFFFF', dx, 0.06, -0.13, 0.12);
        b.ball('#2A1E3B', dx, 0.06, -0.18, 0.06);
      }
      for (const dx of [-0.14, 0.14]) b.ball('#5CB83A', dx, 0.2, 0, 0.08, 0.16, 0.08, 6);
      b.merge(`bugMesh${i}`, this.stage.mats, { ao: false, parent: node, emissive: 0.2 });
      const proxy = pickProxy(this.scene, `bugPick${i}`, 0.9, node);
      proxy.metadata = { bug: i };
      this.bugs.push({ node, proxy, hp: 2, gone: false, phase: i * 1.3 });
    });
  }

  private scrub(bug: Bug, amount: number): void {
    if (bug.gone || this.mode !== 'teeth') return;
    bug.hp -= amount;
    if (this.brush) this.brush.rotation.z = Math.sin(this.time * 30) * 0.3;
    if (bug.hp > 0) {
      this.stage.particles.burst('splash', bug.node.position, 4, '#FFFFFF', '#BDE9FF');
      return;
    }
    bug.gone = true;
    bug.proxy.isPickable = false;
    this.ctx.sfx('pop');
    this.stage.particles.burst('splash', bug.node.position, 14, '#FFFFFF', '#7FD8FF');
    this.tween(bug.node, bug.node.position.add(new Vector3(0, 2.5, -1.5)), 0.6, 0.8, () => bug.node.setEnabled(false));
    if (this.bugs.every((b) => b.gone)) {
      this.firstTry = 1;
      this.target = 'cup';
      void (async () => {
        const token = this.roundToken;
        if (!(await this.wait(700, token))) return;
        this.props.get('cup')!.hint = 6;
        this.ask('cup', 'teeth_rinse');
      })();
    }
  }

  private async tapCup(): Promise<void> {
    if (this.busy || this.target !== 'cup') return;
    const token = this.roundToken;
    this.busy = true;
    this.target = null;
    const cup = this.props.get('cup')!;
    this.ctx.sfx('splash');
    this.tween(cup.node, TEETH_C.add(new Vector3(0.6, 2.4, -0.6)), 0.6, 0.6, () => {
      this.stage.particles.burst('splash', TEETH_C.add(new Vector3(0, 2.1, -0.4)), 30, '#FFFFFF', '#7FD8FF');
      this.sparkleT = 2.4;
    });
    if (!(await this.wait(900, token))) return;
    this.ctx.sfx('chime');
    this.buddy.anim.play('celebrate', 1.4);
    await this.ctx.say('teeth_done');
    if (token !== this.roundToken) return;
    this.finish('teeth', 1);
  }

  /** Brush follows the finger on a plane just in front of the teeth. */
  private brushTo(x: number, y: number): void {
    if (!this.brush) return;
    const ray = this.scene.createPickingRay(x, y, null, this.stage.camera);
    const planeZ = TEETH_C.z - 0.35;
    if (Math.abs(ray.direction.z) < 1e-4) return;
    const d = (planeZ - ray.origin.z) / ray.direction.z;
    if (d <= 0) return;
    const p = ray.origin.add(ray.direction.scale(d));
    this.brush.position.set(clamp(p.x, TEETH_C.x - 2.6, TEETH_C.x + 2.6), clamp(p.y, 0.8, 3.6), planeZ - 0.1);
    for (const b of this.bugs) if (!b.gone && Vector3.Distance(b.node.position, new Vector3(p.x, p.y, b.node.position.z)) < 0.5) this.scrub(b, 0.12);
  }

  // ------------------------------------------------------------- Bake a Cake

  private async bakeAsk(): Promise<void> {
    this.misses = 0;
    if (this.q < BAKE_STEPS.length) {
      const step = BAKE_STEPS[this.q];
      this.ask(step, this.q === 0 ? ['bake_intro', `bake_${step}`] : `bake_${step}`);
    } else if (this.q === BAKE_STEPS.length) {
      this.stirs = 0;
      this.ask('bowl', 'bake_stir');
    } else if (this.q === BAKE_STEPS.length + 1) {
      this.ask('oven', 'bake_oven');
    } else {
      this.ask('berries', 'bake_berries');
    }
  }

  private async tapBake(p: Prop): Promise<void> {
    if (this.busy || !this.target) return;
    const token = this.roundToken;
    // Strawberries can go on by tapping the bowl of berries or the cake.
    if (this.target === 'berries' && (p.id === 'berries' || p.id === 'cake')) return this.addBerry();
    if (p.id !== this.target) return this.gentleMiss(p);
    if (this.misses === 0) this.firstTry++;
    if (p.id === 'bowl') {
      this.stirs++;
      p.bounce = 1;
      this.ctx.sfx('bounce');
      p.node.rotation.y += 1.2;
      this.stage.particles.burst('sparkle', p.node.position.add(new Vector3(0, 0.8, 0)), 6, '#FFF2C9', '#FFFFFF');
      if (this.stirs < 3) return;
      this.busy = true;
      this.target = null;
      this.q++;
      if (!(await this.wait(500, token))) return;
      return this.bakeAsk();
    }
    if (p.id === 'oven') {
      this.busy = true;
      this.target = null;
      this.ctx.sfx('whoosh');
      const bowl = this.props.get('bowl')!;
      this.tween(bowl.node, p.node.position.add(new Vector3(0, 0.9, -0.2)), 0.8, 1, () => bowl.node.setEnabled(false));
      this.doorGlow = 2.2;
      if (!(await this.wait(2300, token))) return;
      this.ctx.sfx('chime');
      this.showCake();
      this.buddy.anim.play('celebrate', 1.2);
      this.q++;
      if (!(await this.wait(900, token))) return;
      return this.bakeAsk();
    }
    // An ingredient hops into the bowl.
    this.busy = true;
    this.target = null;
    this.ctx.sfx('pop');
    const bowl = this.props.get('bowl')!.node.position;
    this.tween(p.node, bowl.add(new Vector3(0, 0.6, 0)), 0.7, 1.4, () => {
      p.node.setEnabled(false);
      this.stage.particles.burst('dust', bowl.add(new Vector3(0, 0.8, 0)), 12, '#FFFFFF', '#FFF2C9');
      this.bowlFill!.scaling.setAll(Math.min(1, 0.4 + 0.3 * (this.q + 1)));
    });
    if (!(await this.wait(1000, token))) return;
    this.q++;
    void this.bakeAsk();
  }

  private showCake(): void {
    this.cake?.dispose();
    const node = new TransformNode('cake', this.scene);
    const b = new PropBatch(this.scene);
    b.cyl('#F7C58B', 0, 0.3, 0, 1.6, 1.6, 0.6, 22);
    b.cyl('#FFFFFF', 0, 0.64, 0, 1.66, 1.66, 0.1, 22);
    b.cyl('#FF9EBB', 0, 0.82, 0, 1.2, 1.2, 0.3, 20);
    b.cyl('#FFFFFF', 0, 1.0, 0, 1.24, 1.24, 0.08, 20);
    b.cyl('#FFFFFF', 0, 0.04, 0, 2, 2, 0.08, 22);
    b.merge('cakeMesh', this.stage.mats, { ao: false, parent: node });
    node.position.set(BAKE_C.x - 0.4, BAKE_C.y + 1.05, BAKE_C.z - 0.1);
    node.scaling.setAll(0.01);
    const proxy = pickProxy(this.scene, 'cakePick', 2.2, node, 0.5);
    proxy.metadata = { prop: 'cake', game: 'bake' };
    this.cake = node;
    this.celebrateAt(node.position.add(new Vector3(0, 1, -0.4)), 'confetti');
  }

  private async addBerry(): Promise<void> {
    if (!this.cake || this.berries.length >= this.berryGoal) return;
    const token = this.roundToken;
    const n = this.berries.length;
    const a = (n / this.berryGoal) * Math.PI * 2;
    const node = new TransformNode(`berry${n}`, this.scene);
    const b = new PropBatch(this.scene);
    b.ball('#FF3355', 0, 0, 0, 0.3, 0.36, 0.3, 10);
    b.cyl('#2EC27E', 0, 0.18, 0, 0.2, 0.05, 0.08, 6);
    b.merge(`berryMesh${n}`, this.stage.mats, { ao: false, parent: node });
    node.position.copyFrom(this.props.get('berries')!.node.position.add(new Vector3(0, 0.4, 0)));
    this.berries.push(node);
    this.ctx.sfx('pop');
    this.tween(node, this.cake.position.add(new Vector3(Math.cos(a) * 0.4, 1.18, Math.sin(a) * 0.4)), 0.5, 0.9);
    this.ctx.bigNumber(n + 1, '#FF3355');
    void this.ctx.say(`num_${n + 1}`);
    if (this.berries.length < this.berryGoal) return;
    this.busy = true;
    this.target = null;
    if (!(await this.wait(1100, token))) return;
    this.ctx.sfx('celebrate');
    this.celebrateAt(this.cake.position.add(new Vector3(0, 1.5, -0.4)), 'confetti');
    this.buddy.anim.play('celebrate', 1.6);
    await this.ctx.say('bake_done');
    if (token !== this.roundToken) return;
    this.finish('bake', BAKE_STEPS.length + 2);
  }

  // ------------------------------------------------------------- Bedtime

  private async tapBed(p: Prop): Promise<void> {
    if (this.busy || !this.target) return;
    if (p.id !== this.target) return this.gentleMiss(p);
    const token = this.roundToken;
    this.busy = true;
    this.target = null;
    if (this.misses === 0) this.firstTry++;
    p.bounce = 1;
    this.ctx.sfx(p.id === 'bath' ? 'splash' : p.id === 'lamp' ? 'soft' : 'chime');
    const step = p.id as (typeof BED_STEPS)[number];
    if (step === 'bath') {
      this.bubbles?.setEnabled(true);
      this.stage.particles.burst('splash', p.node.position.add(new Vector3(0, 1.2, 0)), 20, '#FFFFFF', '#BDE9FF');
    } else if (step === 'pjs') {
      this.stage.particles.burst('sparkle', this.buddy.rig.root.position.add(new Vector3(0, 1.4, -0.4)), 18, '#7FD8FF', '#FFFFFF');
      this.buddy.anim.play('hop');
    } else if (step === 'teeth') {
      this.stage.particles.burst('sparkle', this.buddy.rig.root.position.add(new Vector3(0, 1.8, -0.4)), 12, '#FFFFFF', '#FFFFFF');
    } else if (step === 'book') {
      this.stage.particles.burst('sparkle', p.node.position.add(new Vector3(0, 0.6, 0)), 18, '#FFD23F', '#FF9EBB');
      this.buddy.home.copyFrom(BED_C.add(new Vector3(1.3, 0.9, 1.6)));
    } else {
      this.nightTarget = 1;
      this.stars?.setEnabled(true);
    }
    this.buddy.anim.play(step === 'lamp' ? 'wave' : 'celebrate', 1.2);
    if (!(await this.wait(step === 'lamp' ? 1400 : 900, token))) return;
    this.q++;
    if (this.q >= BED_STEPS.length) {
      await this.ctx.say('bed_done');
      if (token !== this.roundToken) return;
      return this.finish('bed', BED_STEPS.length);
    }
    this.misses = 0;
    this.ask(BED_STEPS[this.q], `bed_${BED_STEPS[this.q]}`);
  }

  // ------------------------------------------------------------- modes

  async enter(first: boolean): Promise<void> {
    this.setMode('menu');
    this.setCamera({ pos: new Vector3(0, 22, -34), target: new Vector3(0, 0, 6) });
    this.flyTo(SHOTS.menu, 2.2);
    this.buddy.anim.play('wave', 1.6);
    await new Promise((r) => setTimeout(r, 900));
    await this.ctx.say(first ? ['town_intro', 'town_menu'] : ['town_menu'], 0.3);
  }

  setMode(mode: string): void {
    super.setMode(mode);
    this.stationProxies.forEach((p) => (p.isPickable = mode === 'menu'));
    for (const p of this.props.values()) p.proxy.isPickable = p.game === mode;
  }

  protected clearGame(): void {
    this.disposePatient();
    this.clearBugs();
    this.cake?.dispose();
    this.cake = null;
    this.berries.forEach((b) => b.dispose());
    this.berries = [];
    this.bowlFill?.scaling.setAll(0.01);
    this.bubbles?.setEnabled(false);
    this.nightTarget = 0;
    this.target = null;
    this.prompt = [];
    this.brushing = false;
    if (this.brush) this.brush.position.copyFrom(TEETH_C.add(new Vector3(-2, 1.4, -0.4)));
    this.resetProps();
    for (const p of this.props.values()) p.node.rotation.y = 0;
  }

  async startGame(game: GameId): Promise<void> {
    if (!(TOWN_GAMES as readonly string[]).includes(game)) return;
    const g = game as TownGame;
    this.setMode(g);
    this.busy = true;
    const token = this.roundToken;
    this.q = 0;
    this.firstTry = 0;
    this.misses = 0;
    if (!(await this.wait(1200, token))) return;
    if (g === 'vet') {
      this.patients = vetPatients(this.rng);
      void this.vetQuestion();
    } else if (g === 'teeth') {
      this.spawnBugs(bugCount(this.ctx.roundsDone('teeth')));
      this.target = 'bug';
      this.prompt = ['teeth_intro'];
      this.busy = false;
      void this.ctx.say('teeth_intro');
    } else if (g === 'bake') {
      this.berryGoal = berryTarget(this.ctx.roundsDone('bake'));
      void this.bakeAsk();
    } else {
      this.ask('bath', ['bed_intro', 'bed_bath']);
    }
  }

  private finish(game: TownGame, total: number): void {
    const stars = game === 'teeth' ? 3 : starsFor(this.firstTry, total);
    this.ctx.sfx('celebrate');
    this.stage.particles.confetti(CENTRES[game].add(new Vector3(0, 2.5, -1)));
    this.buddy.anim.play('celebrate', 2);
    this.ctx.roundDone(game, stars);
  }

  repeatPrompt(): void {
    if (this.mode === 'menu') void this.ctx.say('town_menu');
    else if (this.prompt.length) void this.ctx.say(this.prompt, 0.2);
  }

  // ------------------------------------------------------------- input

  protected onDown(x: number, y: number): void {
    if (this.mode !== 'teeth' || this.cam || this.target !== 'bug') return;
    this.brushing = true;
    this.brushTo(x, y);
  }

  protected onMove(x: number, y: number): void {
    if (this.brushing) this.brushTo(x, y);
  }

  protected onUp(): void {
    this.brushing = false;
  }

  protected onTap(x: number, y: number): void {
    if (this.cam) return;
    const hit = this.pick(x, y);
    const meta = (hit?.pickedMesh as Mesh | undefined)?.metadata;
    if (!meta) return;
    if (meta.station && this.mode === 'menu') {
      this.ctx.sfx('whoosh');
      void this.startGame(meta.station as GameId);
    } else if (meta.bug !== undefined && this.mode === 'teeth') {
      // A tap scrubs too: one tap per bug is enough for small fingers.
      const b = this.bugs[meta.bug as number];
      this.brushTo(x, y);
      if (b) this.scrub(b, 2);
    } else if (meta.prop && this.mode === 'teeth' && meta.prop === 'cup') {
      void this.tapCup();
    } else if (meta.prop && this.mode === 'vet') {
      void this.tapVet(this.props.get(meta.prop)!);
    } else if (meta.prop && this.mode === 'bake') {
      const p = this.props.get(meta.prop);
      if (p) void this.tapBake(p);
      else if (meta.prop === 'cake' && this.target === 'berries') void this.addBerry();
    } else if (meta.prop && this.mode === 'bed') {
      void this.tapBed(this.props.get(meta.prop)!);
    } else if (meta.actor === 'buddy') {
      this.buddy.anim.play(Math.random() > 0.5 ? 'wave' : 'celebrate', 1.3);
      this.ctx.sfx('boing');
    }
  }

  // ------------------------------------------------------------- frame

  protected update(dt: number): void {
    const t = this.time;
    // Tweens: props hop along a little arc.
    for (const tw of this.tweens.slice()) {
      tw.t = Math.min(1, tw.t + dt / tw.dur);
      const k = easeInOut(tw.t);
      const p = Vector3.Lerp(tw.from, tw.to, k);
      p.y += Math.sin(k * Math.PI) * tw.arc;
      tw.node.position.copyFrom(p);
      if (tw.t >= 1) {
        this.tweens.splice(this.tweens.indexOf(tw), 1);
        tw.done?.();
      }
    }
    for (const p of this.props.values()) {
      p.hint = Math.max(0, p.hint - dt);
      p.bounce = Math.max(0, p.bounce - dt * 2.5);
      const glow = p.hint > 0 ? Math.abs(Math.sin(t * 6)) * 0.14 : 0;
      const wiggle = Math.sin(t * 20) * p.bounce * 0.12;
      if (!this.tweens.some((tw) => tw.node === p.node)) p.node.scaling.setAll(1 + glow + Math.abs(wiggle));
    }
    // Sugar bugs wobble and grin; teeth sparkle after the rinse.
    for (const b of this.bugs) {
      if (b.gone) continue;
      b.node.rotation.z = Math.sin(t * 5 + b.phase) * 0.25;
      b.node.scaling.setAll(Math.max(0.5, b.hp / 2) * (1 + Math.sin(t * 7 + b.phase) * 0.05));
    }
    if (this.brush && !this.brushing && this.mode === 'teeth' && this.target === 'bug') this.brush.rotation.z = Math.sin(t * 2) * 0.15;
    if (this.sparkleT > 0) {
      this.sparkleT -= dt;
      if (Math.floor(this.sparkleT * 6) !== Math.floor((this.sparkleT + dt) * 6)) this.stage.particles.burst('sparkle', TEETH_C.add(new Vector3((this.rng() - 0.5) * 2.6, 1.6 + this.rng(), -0.3)), 4, '#FFFFFF', '#FFFFFF');
    }
    // Patient coughs a little puff now and then.
    if (this.patient && this.symptom && this.patients[this.q]?.ailment === 'cough') {
      this.coughT -= dt;
      if (this.coughT <= 0) {
        this.coughT = 2.2;
        this.stage.particles.burst('dust', this.patient.rig.root.position.add(new Vector3(0, 1.6, -0.8)), 6, '#FFFFFF', '#DDE6F2');
        this.patient.anim.play('hop', 0.5);
      }
      this.symptom.position.y = 1.3 + Math.sin(t * 3) * 0.1;
    } else if (this.symptom && this.patients[this.q]?.ailment === 'hot') {
      this.symptom.scaling.setAll(1 + Math.sin(t * 5) * 0.12);
    }
    // Oven glow while baking, chimney smoke always.
    this.doorGlow = Math.max(0, this.doorGlow - dt);
    const oven = this.props.get('oven');
    if (oven && this.doorGlow > 0) oven.node.scaling.setAll(1 + Math.abs(Math.sin(t * 8)) * 0.04);
    if (this.cake && this.cake.scaling.x < 1) this.cake.scaling.setAll(Math.min(1, this.cake.scaling.x + dt * 2.5));
    this.smoke.forEach((s, i) => {
      const k = (t * 0.25 + i * 0.25) % 1;
      const house = i % 2 ? BAKE_C : VET_C;
      s.position.set(house.x + 1.2 + Math.sin(t + i) * 0.3, 5.2 + k * 3, house.z + 4.4);
      s.scaling.setAll(0.4 + k * 0.9);
    });
    // Night falls for bedtime and lifts again afterwards.
    const target = this.mode === 'bed' ? this.nightTarget : 0;
    if (Math.abs(this.night - target) > 0.001) {
      this.night += clamp(target - this.night, -dt * 0.8, dt * 0.8);
      const k = this.night;
      this.lights.forEach(({ l, base }) => (l.intensity = base * (1 - k * 0.65)));
      this.scene.clearColor = Color3.Lerp(this.skyDay, this.skyNight, k).toColor4(1);
      this.scene.fogColor = Color3.Lerp(Color3.FromHexString('#E6F6FF'), this.skyNight, k);
      if (k < 0.05 && target === 0) this.stars?.setEnabled(false);
    }
    if (this.stars?.isEnabled()) this.stars.getChildMeshes().forEach((m) => (m.visibility = clamp(this.night * 1.2, 0, 1)));
  }

  // ------------------------------------------------------------- tests

  debug(): { mode: string; target: string | null; q: number; night: number; items: { id: string; x: number; y: number }[] } {
    const items: { id: string; x: number; y: number }[] = [];
    const add = (id: string, p: Vector3) => items.push({ id, ...projectToScreen(this.scene, p) });
    if (this.mode === 'menu') this.stationProxies.forEach((p) => add(p.metadata.station, p.getAbsolutePosition()));
    for (const p of this.props.values()) if (p.game === this.mode && p.node.isEnabled()) add(p.id, p.proxy.getAbsolutePosition());
    if (this.mode === 'teeth') this.bugs.forEach((b, i) => !b.gone && add(`bug${i}`, b.node.position));
    if (this.cake) add('cake', this.cake.position.add(new Vector3(0, 0.6, 0)));
    return { mode: this.mode, target: this.target, q: this.q, night: Math.round(this.night * 100) / 100, items };
  }
}
