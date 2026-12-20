/**
 * Creative Art Studio: Dottie Duck's open-air studio, with three games.
 *  - Colouring (colour): pick a paint pot, tap a part of the picture on the
 *    easel and it fills with colour. Free creativity, nothing to get wrong.
 *  - Paint Mix (mix): tap two pots; the bowl swirls into the new colour
 *    ("Red and yellow make orange!").
 *  - Shape Builder (build): find the shape for the sparkly space to build a
 *    house, an ice cream or a rocket.
 */
import { buildCritter } from '../../characters/models';
import type { HeroId } from '../../core/types';
import { Color3, CreatePlane, CreateSphere, DynamicTexture, Mesh, StandardMaterial, TransformNode, Vector3 } from '../../engine/babylon';
import type { EngineHost } from '../../engine/EngineHost';
import { createShapeMesh, type PuffyShape } from '../../engine/shapes';
import { COLOUR_WORDS, type ColourId } from '../audio/worldLines';
import { projectToScreen } from '../hub/HubScene';
import type { GameId } from '../store/progress';
import { BaseWorld, shuffle, starsFor, type Actor, type CamShot, type WorldHost } from '../worlds/BaseWorld';
import { flower, islandGround, pickProxy, PropBatch, tree } from '../worlds/kit';
import { PICTURES, floodFill, outlineMask } from './colouring';

const COLOUR_C = new Vector3(-10, 0, 4);
const MIX_C = new Vector3(0, 0, 10);
const BUILD_C = new Vector3(10, 0, 3.5);

const SHOTS: Record<string, CamShot> = {
  menu: { pos: new Vector3(0, 10, -20), target: new Vector3(0, 1.6, 4) },
  colour: { pos: new Vector3(-10, 4.4, -4.6), target: new Vector3(-10, 2.3, 4) },
  mix: { pos: new Vector3(0, 5.6, 1.6), target: new Vector3(0, 1.2, 10) },
  build: { pos: new Vector3(10, 4.4, -4.8), target: new Vector3(10, 2.2, 3.6) },
};

export const PAINT: ColourId[] = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink'];
const MIX_POTS: ColourId[] = ['red', 'yellow', 'blue'];

/** What two primary paints make (null when both are the same). */
export function mixResult(a: ColourId, b: ColourId): { colour: ColourId; line: string } | null {
  const k = [a, b].sort().join('+');
  if (k === 'red+yellow') return { colour: 'orange', line: 'mix_ry' };
  if (k === 'blue+yellow') return { colour: 'green', line: 'mix_by' };
  if (k === 'blue+red') return { colour: 'purple', line: 'mix_rb' };
  return null;
}

export interface BuildPiece {
  shape: PuffyShape;
  colour: string;
  x: number;
  y: number;
  s: number;
  rot?: number;
}

export const BUILDS: { id: 'house' | 'icecream' | 'rocket'; pieces: BuildPiece[] }[] = [
  {
    id: 'house',
    pieces: [
      { shape: 'square', colour: '#FF9F5A', x: 0, y: -0.55, s: 2.1 },
      { shape: 'triangle', colour: '#FF5D73', x: 0, y: 1.15, s: 2.3 },
      { shape: 'circle', colour: '#7FD8FF', x: 0, y: -0.45, s: 0.8 },
    ],
  },
  {
    id: 'icecream',
    pieces: [
      { shape: 'triangle', colour: '#F3C67A', x: 0, y: -0.85, s: 2, rot: Math.PI },
      { shape: 'circle', colour: '#FF9CD0', x: 0, y: 0.6, s: 1.8 },
      { shape: 'heart', colour: '#FF5D73', x: 0, y: 1.6, s: 0.8 },
    ],
  },
  {
    id: 'rocket',
    pieces: [
      { shape: 'square', colour: '#C9D3E8', x: 0, y: -0.45, s: 1.7 },
      { shape: 'triangle', colour: '#FF5D73', x: 0, y: 1.15, s: 1.7 },
      { shape: 'star', colour: '#FFC233', x: 0, y: -0.45, s: 0.85 },
    ],
  },
];
const ALL_SHAPES: PuffyShape[] = ['circle', 'square', 'triangle', 'star', 'heart'];

/** Shapes offered in the tray: the right one plus two others. */
export function buildChoices(target: PuffyShape, r: () => number): PuffyShape[] {
  return shuffle([target, ...shuffle(ALL_SHAPES.filter((s) => s !== target), r).slice(0, 2)], r);
}

interface Pot {
  colour: ColourId;
  node: TransformNode;
  hop: number;
}

interface Choice {
  shape: PuffyShape;
  node: TransformNode;
  home: Vector3;
  wiggle: number;
  hint: number;
  fly: number;
}

export class ArtWorld extends BaseWorld {
  private dottie!: Actor;
  private stationProxies: Mesh[] = [];
  // Colouring.
  private easel!: TransformNode;
  private canvasTex!: DynamicTexture;
  private canvasMesh!: Mesh;
  private outline: HTMLCanvasElement = document.createElement('canvas');
  private paint: HTMLCanvasElement = document.createElement('canvas');
  private mask: Uint8Array = new Uint8Array(0);
  private filled = new Set<number>();
  private regionOf: Int32Array = new Int32Array(0);
  private picture = 0;
  private pots: Pot[] = [];
  private brush: ColourId = 'red';
  private easelWiggle = 0;
  // Paint mix.
  private mixPots: Pot[] = [];
  private bowlPaint!: Mesh;
  private bowlMat!: StandardMaterial;
  private first: ColourId | null = null;
  private made = new Set<ColourId>();
  private swirl = 0;
  private mixFrom = new Color3(1, 1, 1);
  private mixTo = new Color3(1, 1, 1);
  private blob: { mesh: Mesh; from: Vector3; t: number } | null = null;
  // Shape builder.
  private buildGroup!: TransformNode;
  private ghosts: Mesh[] = [];
  private placed: Mesh[] = [];
  private choices: Choice[] = [];
  private buildQueue: number[] = [];
  private buildIdx = 0;
  private piece = 0;
  private flyPiece: { mesh: Mesh; from: Vector3; to: Vector3; t: number } | null = null;
  private launch = 0;
  private q = 0;
  private total = 0;
  private firstTry = 0;
  private misses = 0;
  private butterflies: { node: TransformNode; phase: number }[] = [];
  private splats: { mesh: Mesh; phase: number }[] = [];
  protected buddySpots: Record<string, Vector3> = {
    menu: new Vector3(2.6, 0, -1.4),
    colour: new Vector3(-14.4, 0, 1.4),
    mix: new Vector3(-4.6, 0, 7.4),
    build: new Vector3(6, 0, 0.6),
  };

  constructor(host: EngineHost, ctx: WorldHost, buddy: HeroId) {
    super(host, ctx, buddy, 'art', '#A9E4FF');
    this.scene.fogColor = Color3.FromHexString('#FFF0FA');
    this.buildWorld();
    this.buildCast(buddy);
    this.stage.mats.freezeAll();
    this.setCamera(SHOTS.menu);
  }

  protected shot(mode: string): CamShot {
    return SHOTS[mode] ?? SHOTS.menu;
  }

  protected talker(): Actor | null {
    return this.dottie;
  }

  // ------------------------------------------------------------- scenery

  private crayon(b: PropBatch, x: number, z: number, colour: string, s: number): void {
    b.cyl(colour, x, 1.6 * s, z, 0.7 * s, 0.7 * s, 3.2 * s, 12);
    b.cyl('#FFFFFF', x, 2.4 * s, z, 0.72 * s, 0.72 * s, 0.4 * s, 12);
    b.cyl('#F3D9B0', x, 3.5 * s, z, 0.1 * s, 0.7 * s, 0.6 * s, 12);
    b.cyl(colour, x, 3.86 * s, z, 0, 0.14 * s, 0.16 * s, 10);
  }

  private potMesh(b: PropBatch, colour: string, s: number): void {
    b.cyl('#FFFFFF', 0, 0.35 * s, 0, 0.9 * s, 0.8 * s, 0.7 * s, 18);
    b.cyl(colour, 0, 0.72 * s, 0, 0.8 * s, 0.8 * s, 0.06 * s, 18);
    b.torus('#E8E4F0', 0, 0.7 * s, 0, 0.9 * s, 0.08 * s, 18);
    b.ball(colour, 0.25 * s, 0.62 * s, -0.42 * s, 0.2 * s, 0.4 * s, 0.1 * s);
  }

  private buildWorld(): void {
    const { scene, mats } = this.stage;
    islandGround(scene, mats, 28, { grass: '#9BE58A', grass2: '#6FD07A' });
    const b = new PropBatch(scene);
    // Paint splats on the grass.
    // Rainbow arch over the mixing station.
    const bands = ['#FF5D73', '#FF9F1C', '#FFD23F', '#2EC27E', '#3A86FF', '#9B5DE5'];
    bands.forEach((c, i) => {
      for (let k = 0; k <= 16; k++) {
        const a = (k / 16) * Math.PI;
        const r = 7.2 - i * 0.42;
        b.ball(c, MIX_C.x + Math.cos(a) * r, Math.sin(a) * r * 0.9, MIX_C.z + 3.4, 0.62, 0.62, 0.5, 8);
      }
    });
    b.ball('#FFFFFF', MIX_C.x - 7, 0.4, MIX_C.z + 3.4, 2.2, 1.2, 1.4);
    b.ball('#FFFFFF', MIX_C.x + 7, 0.4, MIX_C.z + 3.4, 2.2, 1.2, 1.4);
    // Giant crayons stand around the studio.
    const crayons: [number, number, string, number][] = [[-19, 10, '#FF5D73', 1.2], [-16, 14, '#3A86FF', 1], [-21, 3, '#FFD23F', 0.9], [18, 12, '#2EC27E', 1.2], [21, 5, '#9B5DE5', 1], [15, 15, '#FF9F1C', 0.9]];
    crayons.forEach(([x, z, c, s]) => this.crayon(b, x, z, c, s));
    [[-6, 17, 1.1, 0], [7, 18, 1, 1], [-22, -6, 0.9, 2], [22, -4, 0.9, 3]].forEach(([x, z, s, v]) => tree(b, x, z, s, v));
    for (let i = 0; i < 30; i++) {
      const a = i * 2.39996;
      const r = 8 + (i % 8) * 2.4;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r * 0.8 + 2;
      if (Math.hypot(x - COLOUR_C.x, z - COLOUR_C.z) < 6.5 || Math.hypot(x - BUILD_C.x, z - BUILD_C.z) < 6 || Math.hypot(x - MIX_C.x, z - MIX_C.z) < 7) continue;
      flower(b, x, z, i, 1.2);
    }
    // Easel legs and a little paint table.
    b.cyl('#C48A50', COLOUR_C.x - 2.3, 2.3, COLOUR_C.z + 1.5, 0.22, 0.22, 4.8, 8).rotation.z = 0.12;
    b.cyl('#C48A50', COLOUR_C.x + 2.3, 2.3, COLOUR_C.z + 1.5, 0.22, 0.22, 4.8, 8).rotation.z = -0.12;
    b.cyl('#A8743F', COLOUR_C.x, 2.2, COLOUR_C.z + 2.4, 0.22, 0.22, 4.6, 8).rotation.x = -0.25;
    b.box('#C48A50', COLOUR_C.x, 0.55, COLOUR_C.z + 1.35, 5.4, 0.22, 0.5);
    b.box('#FFF3E0', COLOUR_C.x, 0.7, COLOUR_C.z - 1.6, 7.6, 0.16, 1.6);
    for (const x of [-3.5, 3.5]) b.cyl('#C48A50', COLOUR_C.x + x, 0.32, COLOUR_C.z - 1.6, 0.2, 0.2, 0.64, 8);
    // Mixing bowl.
    b.cyl('#FFFFFF', MIX_C.x, 0.55, MIX_C.z - 1.6, 3.2, 2.2, 1.1, 24);
    b.torus('#E8E4F0', MIX_C.x, 1.1, MIX_C.z - 1.6, 3.2, 0.16, 24);
    // Builder board with a frame.
    b.box('#FFF8EC', BUILD_C.x, 2.8, BUILD_C.z + 1.5, 6.2, 5, 0.3);
    b.box('#9B5DE5', BUILD_C.x, 5.35, BUILD_C.z + 1.5, 6.6, 0.3, 0.4);
    b.box('#9B5DE5', BUILD_C.x, 0.25, BUILD_C.z + 1.5, 6.6, 0.3, 0.4);
    for (const x of [-3.2, 3.2]) b.box('#9B5DE5', BUILD_C.x + x, 2.8, BUILD_C.z + 1.5, 0.3, 5.4, 0.4);
    b.box('#C48A50', BUILD_C.x, 0.6, BUILD_C.z - 1.8, 7, 0.2, 1.6);
    for (const x of [-3.2, 3.2]) b.cyl('#C48A50', BUILD_C.x + x, 0.3, BUILD_C.z - 1.8, 0.2, 0.2, 0.6, 8);
    b.merge('studio', mats);

    // Wobbly paint splats.
    const splatCols = ['#FF5D73', '#FFD23F', '#3A86FF', '#2EC27E', '#9B5DE5', '#FF9F1C'];
    for (let i = 0; i < 9; i++) {
      const a = i * 0.71 + 0.3;
      const r = 6 + (i % 3) * 5;
      const sb = new PropBatch(scene);
      sb.cyl(splatCols[i % 6], 0, 0, 0, 1.6, 1.6, 0.04, 16);
      for (let k = 0; k < 4; k++) sb.cyl(splatCols[i % 6], Math.cos(k * 1.7) * 1.1, 0, Math.sin(k * 1.7) * 1.1, 0.5, 0.5, 0.04, 10);
      const m = sb.merge(`splat${i}`, mats, { ao: false, emissive: 0.2 });
      if (m) {
        m.position.set(Math.cos(a) * r, 0.03, Math.sin(a) * r * 0.6 - 4);
        this.splats.push({ mesh: m, phase: i });
      }
    }

    // The easel canvas (a live paint texture).
    this.easel = new TransformNode('easel', scene);
    this.easel.position.set(COLOUR_C.x, 2.95, COLOUR_C.z + 1.2);
    this.canvasTex = new DynamicTexture('easelTex', { width: 512, height: 512 }, scene, true);
    this.canvasMesh = CreatePlane('easelCanvas', { width: 4.4, height: 4.4 }, scene);
    this.canvasMesh.parent = this.easel;
    const cm = new StandardMaterial('easelMat', scene);
    cm.diffuseTexture = this.canvasTex;
    cm.emissiveColor = new Color3(0.55, 0.55, 0.55);
    cm.specularColor = new Color3(0, 0, 0);
    this.canvasMesh.material = cm;
    this.canvasMesh.metadata = { canvas: true };
    this.outline.width = this.outline.height = 512;
    this.paint.width = this.paint.height = 512;
    this.setPicture(0);
    PAINT.forEach((c, i) => {
      const node = new TransformNode(`pot_${c}`, scene);
      node.position.set(COLOUR_C.x - 3.15 + i * 1.05, 0.78, COLOUR_C.z - 1.6);
      const pb = new PropBatch(scene);
      this.potMesh(pb, COLOUR_WORDS[c].hex, 0.85);
      pb.merge(`potMesh_${c}`, mats, { parent: node, ao: false });
      const proxy = pickProxy(scene, `potPick_${c}`, 1.2, node, 0.4);
      proxy.metadata = { pot: c };
      this.pots.push({ colour: c, node, hop: 0 });
    });

    // Paint-mix pots and the paint in the bowl.
    MIX_POTS.forEach((c, i) => {
      const node = new TransformNode(`mixPot_${c}`, scene);
      node.position.set(MIX_C.x - 3.4 + i * 3.4, 0, MIX_C.z + 1);
      const pb = new PropBatch(scene);
      this.potMesh(pb, COLOUR_WORDS[c].hex, 2.2);
      pb.merge(`mixPotMesh_${c}`, mats, { parent: node });
      const proxy = pickProxy(scene, `mixPick_${c}`, 2.6, node, 0.9);
      proxy.metadata = { mixPot: c };
      this.mixPots.push({ colour: c, node, hop: 0 });
    });
    this.bowlPaint = createShapeMesh('bowlPaint', scene, 'circle', 0.05);
    this.bowlPaint.rotation.x = Math.PI / 2;
    this.bowlPaint.scaling.setAll(5.2);
    this.bowlPaint.position.set(MIX_C.x, 1.06, MIX_C.z - 1.6);
    this.bowlMat = new StandardMaterial('bowlMat', scene);
    this.bowlMat.diffuseColor = new Color3(1, 1, 1);
    this.bowlMat.emissiveColor = new Color3(0.3, 0.3, 0.3);
    this.bowlPaint.material = this.bowlMat;
    this.bowlPaint.isPickable = false;
    this.bowlPaint.setEnabled(false);

    this.buildGroup = new TransformNode('buildGroup', scene);
    this.buildGroup.position.set(BUILD_C.x, 2.8, BUILD_C.z + 1.3);

    // Butterflies drift around the studio.
    for (let i = 0; i < 4; i++) {
      const node = new TransformNode(`fly${i}`, scene);
      const fb = new PropBatch(scene);
      const c = ['#FF7EB6', '#FFD23F', '#7FD8FF', '#B98CFF'][i];
      fb.ball(c, -0.22, 0.05, 0, 0.4, 0.34, 0.05, 8);
      fb.ball(c, 0.22, 0.05, 0, 0.4, 0.34, 0.05, 8);
      fb.ball('#2A1E3B', 0, 0, 0, 0.08, 0.3, 0.08, 6);
      fb.merge(`flyMesh${i}`, mats, { ao: false, parent: node, emissive: 0.4 });
      this.butterflies.push({ node, phase: i * 1.6 });
    }

    const stations: [GameId, Vector3, number][] = [
      ['colour', COLOUR_C.add(new Vector3(0, 2.6, 1)), 7],
      ['mix', MIX_C.add(new Vector3(0, 1.2, 0)), 8],
      ['build', BUILD_C.add(new Vector3(0, 2.6, 1)), 7],
    ];
    for (const [id, p, d] of stations) {
      const node = new TransformNode(`station_${id}`, scene);
      node.position.copyFrom(p);
      const proxy = pickProxy(scene, `stationPick_${id}`, d, node);
      proxy.metadata = { station: id };
      this.stationProxies.push(proxy);
    }
    this.addClouds(5, 15);
  }

  private buildCast(buddy: HeroId): void {
    const { scene, mats, low } = this.stage;
    const rig = buildCritter(scene, mats, 'duck', !low);
    rig.visual.scaling.scaleInPlace(1.35);
    this.dottie = this.actor(rig, -1.8, 0, 4.4);
    // An artist's beret.
    const hb = new PropBatch(scene);
    hb.ball('#FF5D73', 0, 0, 0, 0.62, 0.18, 0.62, 14);
    hb.ball('#FF5D73', 0, 0.1, 0, 0.12);
    const beret = hb.merge('beret', mats, { ao: false, parent: rig.head });
    if (beret) {
      beret.position.set(0.06, 0.78, 0.02);
      beret.rotation.z = -0.25;
    }
    const dp = pickProxy(scene, 'pickDottie', 2.4, rig.root, 1);
    dp.metadata = { actor: 'dottie' };
    this.setBuddy(buddy);
  }

  // ------------------------------------------------------------- Colouring

  private setPicture(i: number): void {
    this.picture = i % PICTURES.length;
    const oc = this.outline.getContext('2d')!;
    oc.clearRect(0, 0, 512, 512);
    PICTURES[this.picture].draw(oc, 512);
    const data = oc.getImageData(0, 0, 512, 512).data;
    this.mask = outlineMask(data, 512, 512);
    this.regionOf = new Int32Array(512 * 512).fill(-1);
    this.filled.clear();
    const pc = this.paint.getContext('2d')!;
    pc.fillStyle = '#FFFFFF';
    pc.fillRect(0, 0, 512, 512);
    this.redrawCanvas();
  }

  private redrawCanvas(): void {
    const ctx = this.canvasTex.getContext() as unknown as CanvasRenderingContext2D;
    ctx.drawImage(this.paint, 0, 0);
    ctx.drawImage(this.outline, 0, 0);
    this.canvasTex.update(true);
  }

  /** Fill the region under a texture coordinate; returns the region id, or -1. */
  fillAt(u: number, v: number, colour: ColourId): number {
    const x = Math.round(u * 511);
    const y = Math.round((1 - v) * 511);
    const pc = this.paint.getContext('2d')!;
    const img = pc.getImageData(0, 0, 512, 512);
    const region = floodFill(this.mask, 512, 512, x, y, COLOUR_WORDS[colour].hex, img.data, this.regionOf);
    if (region < 0) return -1;
    pc.putImageData(img, 0, 0);
    this.redrawCanvas();
    return region;
  }

  private async tapCanvas(u: number, v: number): Promise<void> {
    if (this.busy) return;
    const token = this.roundToken;
    const region = this.fillAt(u, v, this.brush);
    if (region < 0) return;
    this.ctx.sfx('splash');
    this.easelWiggle = 0.6;
    const p = this.easel.position.add(new Vector3((u - 0.5) * 4.4, (v - 0.5) * 4.4, -0.3));
    this.stage.particles.burst('splash', p, 16, COLOUR_WORDS[this.brush].hex, '#FFFFFF');
    const fresh = !this.filled.has(region);
    this.filled.add(region);
    if (fresh && this.filled.size >= 6) {
      this.busy = true;
      if (!(await this.wait(500, token))) return;
      this.easelWiggle = 2;
      this.stage.particles.confetti(this.easel.position.add(new Vector3(0, 1, -0.6)));
      this.dottie.anim.play('celebrate', 1.6);
      await this.ctx.say('colour_done');
      if (token === this.roundToken) this.finish('colour', 3);
    }
  }

  private tapPot(p: Pot): void {
    this.brush = p.colour;
    p.hop = 1;
    this.ctx.sfx('pop');
    void this.ctx.say(`col_${p.colour}`);
  }

  // ------------------------------------------------------------- Paint Mix

  private async tapMixPot(p: Pot): Promise<void> {
    if (this.busy || this.blob) return;
    const token = this.roundToken;
    p.hop = 1;
    this.ctx.sfx('pop');
    const mesh = CreateSphere('blob', { diameter: 0.9, segments: 10 }, this.scene);
    const mat = new StandardMaterial('blobMat', this.scene);
    mat.diffuseColor = Color3.FromHexString(COLOUR_WORDS[p.colour].hex);
    mat.emissiveColor = mat.diffuseColor.scale(0.3);
    mesh.material = mat;
    mesh.isPickable = false;
    const from = p.node.position.add(new Vector3(0, 2, 0));
    mesh.position.copyFrom(from);
    this.blob = { mesh, from, t: 0 };
    this.busy = true;
    if (!(await this.wait(550, token))) return;
    this.blob?.mesh.dispose();
    this.blob = null;
    this.ctx.sfx('splash');
    this.stage.particles.burst('splash', this.bowlPaint.position.add(new Vector3(0, 0.3, 0)), 18, COLOUR_WORDS[p.colour].hex, '#FFFFFF');
    const col = Color3.FromHexString(COLOUR_WORDS[p.colour].hex);
    if (!this.first) {
      this.first = p.colour;
      this.bowlPaint.setEnabled(true);
      this.mixFrom = col;
      this.mixTo = col;
      this.swirl = 0.001;
      this.busy = false;
      void this.ctx.say(`col_${p.colour}`);
      return;
    }
    const res = mixResult(this.first, p.colour);
    if (!res) {
      await this.ctx.say('mix_same');
      if (token !== this.roundToken) return;
      this.busy = false;
      return;
    }
    this.mixFrom = Color3.FromHexString(COLOUR_WORDS[this.first].hex);
    this.mixTo = Color3.FromHexString(COLOUR_WORDS[res.colour].hex);
    this.swirl = 1;
    this.ctx.sfx('chime');
    const fresh = !this.made.has(res.colour);
    this.made.add(res.colour);
    if (!(await this.wait(1000, token))) return;
    this.stage.particles.burst('sparkle', this.bowlPaint.position.add(new Vector3(0, 1, 0)), 26, COLOUR_WORDS[res.colour].hex, '#FFFFFF');
    this.dottie.anim.play('celebrate', 1.2);
    const said = this.ctx.say(res.line);
    if (fresh && this.made.size === 3) {
      await said;
      if (token !== this.roundToken) return;
      this.stage.particles.confetti(MIX_C.add(new Vector3(0, 2.5, -1)));
      await this.ctx.say('mix_done');
      if (token === this.roundToken) this.finish('mix', 3);
      return;
    }
    // Empty the bowl while the result is still being said, so the next mix can start right away.
    if (!(await this.wait(1400, token))) return;
    this.first = null;
    this.bowlPaint.setEnabled(false);
    this.busy = false;
  }

  // ------------------------------------------------------------- Shape Builder

  private clearBuild(): void {
    this.ghosts.forEach((g) => g.dispose());
    this.placed.forEach((g) => g.dispose());
    this.choices.forEach((c) => c.node.dispose());
    this.flyPiece?.mesh.dispose();
    this.flyPiece = null;
    this.ghosts = [];
    this.placed = [];
    this.choices = [];
    this.buildGroup.position.set(BUILD_C.x, 2.8, BUILD_C.z + 1.3);
    this.buildGroup.rotation.z = 0;
    this.launch = 0;
  }

  private shapeMat(hex: string): StandardMaterial {
    const m = new StandardMaterial(`shapeMat${hex}${Math.random()}`, this.scene);
    m.diffuseColor = Color3.FromHexString(hex);
    m.emissiveColor = Color3.FromHexString(hex).scale(0.28);
    m.specularColor = new Color3(0.5, 0.5, 0.5);
    m.specularPower = 40;
    return m;
  }

  private startBuild(): void {
    this.clearBuild();
    const def = BUILDS[this.buildQueue[this.buildIdx]];
    def.pieces.forEach((pc, i) => {
      const g = createShapeMesh(`ghost${i}`, this.scene, pc.shape, 0.04);
      g.material = this.stage.mats.color(pc.colour, { emissive: 0.55, alpha: 0.42 });
      g.parent = this.buildGroup;
      g.position.set(pc.x, pc.y, -0.05 - i * 0.12);
      g.scaling.setAll(pc.s);
      g.rotation.z = pc.rot ?? 0;
      g.isPickable = false;
      this.ghosts.push(g);
    });
    this.piece = 0;
    void this.pieceQuestion();
  }

  private async pieceQuestion(): Promise<void> {
    const token = this.roundToken;
    this.choices.forEach((c) => c.node.dispose());
    this.choices = [];
    this.misses = 0;
    const def = BUILDS[this.buildQueue[this.buildIdx]];
    const target = def.pieces[this.piece];
    buildChoices(target.shape, this.rng).forEach((shape, i) => {
      const node = new TransformNode(`choice_${shape}`, this.scene);
      const home = new Vector3(BUILD_C.x - 2.4 + i * 2.4, 1.55, BUILD_C.z - 2);
      node.position.set(home.x, 5, home.z);
      const m = createShapeMesh(`choiceMesh_${shape}`, this.scene, shape, 0.24);
      m.material = this.shapeMat(shape === target.shape ? target.colour : ['#3A86FF', '#2EC27E', '#9B5DE5', '#FF9F1C', '#FF7EB6'][ALL_SHAPES.indexOf(shape)]);
      m.parent = node;
      m.scaling.setAll(1.3);
      m.isPickable = false;
      const proxy = pickProxy(this.scene, `choicePick_${shape}`, 2, node);
      proxy.metadata = { shape };
      this.choices.push({ shape, node, home, wiggle: 0, hint: 0, fly: 0 });
    });
    this.ctx.sfx('whoosh');
    if (!(await this.wait(700, token))) return;
    this.busy = false;
    void this.ctx.say(['build_find', `shape_${target.shape}`], 0.12);
  }

  private async tapShape(c: Choice): Promise<void> {
    if (this.busy) return;
    const token = this.roundToken;
    const def = BUILDS[this.buildQueue[this.buildIdx]];
    const target = def.pieces[this.piece];
    if (c.shape === target.shape) {
      this.busy = true;
      this.q++;
      if (this.misses === 0) this.firstTry++;
      this.ctx.sfx('chime');
      const ghost = this.ghosts[this.piece];
      const m = createShapeMesh(`placed${this.piece}`, this.scene, target.shape, 0.22);
      m.material = this.shapeMat(target.colour);
      m.isPickable = false;
      m.scaling.setAll(target.s);
      m.rotation.z = target.rot ?? 0;
      m.position.copyFrom(c.node.position);
      c.node.dispose();
      this.choices = this.choices.filter((x) => x !== c);
      const to = ghost.getAbsolutePosition().add(new Vector3(0, 0, -0.1));
      this.flyPiece = { mesh: m, from: m.position.clone(), to, t: 0 };
      if (!(await this.wait(650, token))) return;
      m.parent = this.buildGroup;
      m.position.set(target.x, target.y, -0.12 - this.piece * 0.12);
      this.flyPiece = null;
      ghost.setEnabled(false);
      this.placed.push(m);
      this.stage.particles.burst('sparkle', to, 18, '#FFFFFF', target.colour);
      this.ctx.sfx('pop');
      await this.ctx.say(`shape_${target.shape}`);
      if (token !== this.roundToken) return;
      this.piece++;
      if (this.piece < def.pieces.length) return void this.pieceQuestion();
      // Finished picture: it comes alive.
      this.choices.forEach((x) => x.node.dispose());
      this.choices = [];
      this.launch = def.id === 'rocket' ? 0.001 : 0;
      this.buildGroup.rotation.z = 0;
      this.stage.particles.confetti(this.buildGroup.position.add(new Vector3(0, 1, -1)));
      this.ctx.sfx(def.id === 'rocket' ? 'whoosh' : 'celebrate');
      this.dottie.anim.play('celebrate', 1.6);
      this.buddy.anim.play('celebrate', 1.4);
      await this.ctx.say(`build_${def.id}`);
      if (token !== this.roundToken) return;
      await this.ctx.praise();
      if (token !== this.roundToken) return;
      this.buildIdx++;
      if (this.buildIdx >= this.buildQueue.length) return this.finish('build', starsFor(this.firstTry, this.total));
      this.startBuild();
    } else {
      this.misses++;
      c.wiggle = 1;
      this.ctx.sfx('soft');
      await this.ctx.say(`shape_${c.shape}`);
      if (token !== this.roundToken) return;
      if (this.misses >= 2) {
        const t = this.choices.find((x) => x.shape === target.shape);
        if (t) t.hint = 4;
      }
      await this.ctx.say('try_again');
      if (token === this.roundToken) void this.ctx.say(['build_find', `shape_${target.shape}`], 0.12);
    }
  }

  // ------------------------------------------------------------- modes

  async enter(first: boolean): Promise<void> {
    this.setMode('menu');
    this.setCamera({ pos: new Vector3(0, 24, -40), target: new Vector3(0, 0, 8) });
    this.flyTo(SHOTS.menu, 2.2);
    this.dottie.anim.play('wave', 1.6);
    this.buddy.anim.play('hop');
    await new Promise((r) => setTimeout(r, 900));
    this.ctx.sfx('quack');
    await this.ctx.say(first ? ['art_intro', 'art_menu'] : ['art_menu'], 0.3);
  }

  setMode(mode: string): void {
    super.setMode(mode);
    this.stationProxies.forEach((p) => (p.isPickable = mode === 'menu'));
    this.dottie.home.copyFrom(mode === 'colour' ? new Vector3(-5.4, 0, 1.2) : mode === 'mix' ? new Vector3(4.8, 0, 7.6) : mode === 'build' ? new Vector3(14.4, 0, 1.2) : new Vector3(-1.8, 0, 4.4));
  }

  protected clearGame(): void {
    this.clearBuild();
    this.blob?.mesh.dispose();
    this.blob = null;
    this.first = null;
    this.bowlPaint?.setEnabled(false);
  }

  async startGame(game: GameId): Promise<void> {
    if (game !== 'colour' && game !== 'mix' && game !== 'build') return;
    this.setMode(game);
    this.busy = true;
    const token = this.roundToken;
    this.q = 0;
    this.firstTry = 0;
    if (!(await this.wait(1000, token))) return;
    if (game === 'colour') {
      this.setPicture(this.ctx.roundsDone('colour'));
      this.brush = 'red';
      this.busy = false;
      await this.ctx.say('colour_intro');
    } else if (game === 'mix') {
      this.made.clear();
      this.busy = false;
      await this.ctx.say('mix_intro');
    } else {
      const start = this.ctx.roundsDone('build') % BUILDS.length;
      this.buildQueue = [start, (start + 1) % BUILDS.length];
      this.total = this.buildQueue.reduce((a, i) => a + BUILDS[i].pieces.length, 0);
      this.buildIdx = 0;
      await this.ctx.say('build_intro');
      if (token === this.roundToken) this.startBuild();
    }
  }

  private finish(game: GameId, stars: number): void {
    this.busy = true;
    this.ctx.sfx('celebrate');
    this.stage.particles.confetti(this.shot(game).target.add(new Vector3(0, 1.5, -1)));
    this.buddy.anim.play('celebrate', 2);
    this.dottie.anim.play('celebrate', 2);
    this.ctx.roundDone(game, stars);
  }

  repeatPrompt(): void {
    if (this.mode === 'menu') void this.ctx.say('art_menu');
    else if (this.mode === 'colour') void this.ctx.say('colour_intro');
    else if (this.mode === 'mix') void this.ctx.say('mix_intro');
    else if (this.mode === 'build' && this.buildQueue.length) {
      const pc = BUILDS[this.buildQueue[this.buildIdx]]?.pieces[this.piece];
      if (pc) void this.ctx.say(['build_find', `shape_${pc.shape}`], 0.12);
    }
  }

  // ------------------------------------------------------------- input

  protected onTap(x: number, y: number): void {
    if (this.cam) return;
    const hit = this.pick(x, y);
    const meta = (hit?.pickedMesh as Mesh | undefined)?.metadata;
    if (!meta) return;
    if (meta.station && this.mode === 'menu') {
      this.ctx.sfx('whoosh');
      void this.startGame(meta.station as GameId);
    } else if (meta.pot && this.mode === 'colour') {
      this.tapPot(this.pots.find((p) => p.colour === meta.pot)!);
    } else if (meta.canvas && this.mode === 'colour') {
      const uv = hit?.getTextureCoordinates();
      if (uv) void this.tapCanvas(uv.x, uv.y);
    } else if (meta.mixPot && this.mode === 'mix') {
      void this.tapMixPot(this.mixPots.find((p) => p.colour === meta.mixPot)!);
    } else if (meta.shape && this.mode === 'build') {
      const c = this.choices.find((cc) => cc.shape === meta.shape);
      if (c) void this.tapShape(c);
    } else if (meta.actor === 'dottie') {
      this.dottie.anim.play(Math.random() > 0.5 ? 'wave' : 'celebrate', 1.3);
      this.ctx.sfx('quack');
      if (this.mode === 'menu') void this.ctx.say('dottie_hello');
    } else if (meta.actor === 'buddy') {
      this.buddy.anim.play(Math.random() > 0.5 ? 'wave' : 'celebrate', 1.3);
      this.ctx.sfx('boing');
    }
  }

  // ------------------------------------------------------------- frame

  protected update(dt: number): void {
    const t = this.time;
    for (const p of [...this.pots, ...this.mixPots]) {
      p.hop = Math.max(0, p.hop - dt * 2);
      const sel = this.mode === 'colour' && this.pots.includes(p) && p.colour === this.brush;
      p.node.position.y = (this.pots.includes(p) ? 0.78 : 0) + Math.sin(p.hop * Math.PI) * 0.6 + (sel ? 0.18 + Math.sin(t * 4) * 0.06 : 0);
      p.node.scaling.setAll(sel ? 1.18 : 1);
    }
    this.easelWiggle = Math.max(0, this.easelWiggle - dt * 1.5);
    this.easel.rotation.z = Math.sin(t * 16) * this.easelWiggle * 0.03;
    this.easel.scaling.setAll(1 + Math.sin(this.easelWiggle * 6) * 0.02 * this.easelWiggle);
    if (this.blob) {
      this.blob.t = Math.min(1, this.blob.t + dt / 0.5);
      const k = this.blob.t;
      const to = this.bowlPaint.position.add(new Vector3(0, 0.3, 0));
      this.blob.mesh.position = Vector3.Lerp(this.blob.from, to, k);
      this.blob.mesh.position.y += Math.sin(k * Math.PI) * 2.2;
    }
    if (this.swirl > 0) {
      this.swirl = Math.max(0, this.swirl - dt * 0.9);
      const k = 1 - this.swirl;
      this.bowlMat.diffuseColor = Color3.Lerp(this.mixFrom, this.mixTo, k);
      this.bowlMat.emissiveColor = this.bowlMat.diffuseColor.scale(0.3);
    }
    this.bowlPaint.rotation.y += dt * (0.5 + this.swirl * 6);
    for (const c of this.choices) {
      c.wiggle = Math.max(0, c.wiggle - dt * 1.6);
      c.hint = Math.max(0, c.hint - dt);
      const p = c.node.position;
      p.x = c.home.x;
      p.z = c.home.z;
      p.y = p.y > c.home.y + 0.02 ? Math.max(c.home.y, p.y - dt * 9) : c.home.y + Math.sin(t * 2 + c.home.x) * 0.1;
      c.node.rotation.z = Math.sin(t * 22) * c.wiggle * 0.3;
      c.node.rotation.y = Math.sin(t * 1.5 + c.home.x) * 0.25;
      c.node.scaling.setAll(1 + (c.hint > 0 ? Math.abs(Math.sin(t * 6)) * 0.18 : 0));
    }
    if (this.flyPiece) {
      const f = this.flyPiece;
      f.t = Math.min(1, f.t + dt / 0.6);
      f.mesh.position = Vector3.Lerp(f.from, f.to, f.t);
      f.mesh.position.y += Math.sin(f.t * Math.PI) * 1.2;
      f.mesh.rotation.y = (1 - f.t) * Math.PI * 2;
    }
    for (const g of this.ghosts) if (g.isEnabled()) g.visibility = 0.55 + Math.sin(t * 5) * 0.25;
    const cur = this.ghosts[this.piece];
    if (cur && cur.isEnabled()) cur.visibility = 0.8 + Math.sin(t * 9) * 0.2;
    if (this.launch > 0) {
      this.launch += dt;
      const k = this.launch;
      this.buildGroup.position.y = 2.8 + (k < 1.4 ? Math.sin((k / 1.4) * Math.PI) * 2.2 : 0);
      if (k < 1.4 && Math.floor(k * 20) % 2 === 0) this.stage.particles.burst('sparkle', this.buildGroup.position.add(new Vector3(0, -1.5, -0.3)), 4, '#FFC233', '#FF5D73');
      if (k > 1.6) this.launch = 0;
    } else if (this.placed.length && this.choices.length === 0 && !this.flyPiece) {
      this.buildGroup.rotation.z = Math.sin(t * 6) * 0.04;
    }
    for (const s of this.splats) s.mesh.scaling.setAll(1 + Math.sin(t * 1.3 + s.phase) * 0.06);
    this.butterflies.forEach((bf, i) => {
      const a = t * 0.3 + bf.phase;
      bf.node.position.set(Math.cos(a) * (8 + i * 2), 3 + Math.sin(t * 1.3 + i) * 0.8, 4 + Math.sin(a * 1.3) * 6);
      bf.node.rotation.y = -a;
      bf.node.scaling.x = 0.4 + Math.abs(Math.sin(t * 9 + i)) * 0.6;
    });
  }

  // ------------------------------------------------------------- tests

  debug(): { mode: string; busy: boolean; target: string | null; q: number; filled: number; made: string[]; items: { id: string; x: number; y: number }[] } {
    const items: { id: string; x: number; y: number }[] = [];
    const sp = (p: Vector3) => projectToScreen(this.scene, p);
    if (this.mode === 'menu') this.stationProxies.forEach((p) => items.push({ id: p.metadata.station, ...sp(p.getAbsolutePosition()) }));
    if (this.mode === 'colour') {
      this.pots.forEach((p) => items.push({ id: `pot_${p.colour}`, ...sp(p.node.position.add(new Vector3(0, 0.4, 0))) }));
      // Test points inside different parts of the picture.
      PICTURES[this.picture].probes.forEach(([u, v], i) => items.push({ id: `region${i}`, ...sp(this.easel.position.add(new Vector3((u - 0.5) * 4.4, (0.5 - v) * 4.4, 0))) }));
    }
    if (this.mode === 'mix') this.mixPots.forEach((p) => items.push({ id: `mix_${p.colour}`, ...sp(p.node.position.add(new Vector3(0, 1, 0))) }));
    if (this.mode === 'build') this.choices.forEach((c) => items.push({ id: `shape_${c.shape}`, ...sp(c.node.position) }));
    const pc = this.mode === 'build' && this.buildQueue.length ? BUILDS[this.buildQueue[this.buildIdx]]?.pieces[this.piece] : null;
    return { mode: this.mode, busy: this.busy, target: pc ? pc.shape : null, q: this.q, filled: this.filled.size, made: [...this.made], items };
  }
}
