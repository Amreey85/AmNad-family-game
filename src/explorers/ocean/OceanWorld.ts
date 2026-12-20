/**
 * Ocean Discovery: Shelly the sea turtle's beach and lagoon, with three games.
 *  - Sea Friends (sea): tap each sea friend to hear its name and a fact.
 *  - Colour Fish (fish): "Tap the fish that is ... red!" Colour recognition.
 *  - Clean the Sea (clean): tap the rubbish to put it in the recycling bin,
 *    counting as you go. Caring for nature and helping others.
 * Wrong taps get a wiggle and a gentle "let's try again"; nothing is lost.
 */
import type { HeroId } from '../../core/types';
import { Color3, Mesh, TransformNode, Vector3 } from '../../engine/babylon';
import type { EngineHost } from '../../engine/EngineHost';
import { SEA_IDS, type SeaId } from '../audio/studioLines';
import { COLOUR_WORDS, type ColourId } from '../audio/worldLines';
import { projectToScreen } from '../hub/HubScene';
import type { GameId } from '../store/progress';
import { BaseWorld, shuffle, starsFor, type Actor, type CamShot, type WorldHost } from '../worlds/BaseWorld';
import { buildCreature } from '../worlds/creatures';
import { islandGround, pickProxy, PropBatch, rock } from '../worlds/kit';

const SEA_C = new Vector3(-10, 0, 4);
const FISH_C = new Vector3(0, 0, 10);
const CLEAN_C = new Vector3(10, 0, 3.5);

const SHOTS: Record<string, CamShot> = {
  menu: { pos: new Vector3(0, 10, -20), target: new Vector3(0, 1.4, 4) },
  sea: { pos: new Vector3(-10, 6.4, -5.6), target: new Vector3(-10, 1.2, 4.2) },
  fish: { pos: new Vector3(0, 5.4, 0.4), target: new Vector3(0, 1.4, 10) },
  clean: { pos: new Vector3(10, 6.6, -5.6), target: new Vector3(10, 0.9, 3.8) },
};

export const FISH_COLOURS: ColourId[] = ['red', 'blue', 'yellow', 'green', 'purple', 'orange', 'pink'];

/** Choices for one Colour Fish question: 3 fish at first, then 4. */
export function fishQuestion(roundsDone: number, r: () => number, target: ColourId): ColourId[] {
  const n = roundsDone < 1 ? 3 : 4;
  return shuffle([target, ...shuffle(FISH_COLOURS.filter((c) => c !== target), r).slice(0, n - 1)], r);
}

interface Prop {
  id: string;
  node: TransformNode;
  base: Vector3;
  wiggle: number;
  phase: number;
  hint: number;
  /** Rigged friends (crab, octopus) animate through their actor. */
  actor?: Actor;
}

interface Junk {
  node: TransformNode;
  home: Vector3;
  from: Vector3;
  t: number;
  state: 'idle' | 'fly' | 'gone';
}

export class OceanWorld extends BaseWorld {
  private shelly!: Actor;
  private friends: Prop[] = [];
  private met = new Set<SeaId>();
  private stationProxies: Mesh[] = [];
  private fish: Prop[] = [];
  private junk: Junk[] = [];
  private bin!: TransformNode;
  private binLid!: TransformNode;
  private binPop = 0;
  private cleaned = 0;
  private queue: ColourId[] = [];
  private q = 0;
  private firstTry = 0;
  private misses = 0;
  private target: ColourId | null = null;
  private leapers: { node: TransformNode; phase: number; x: number; z: number }[] = [];
  private gulls: { node: TransformNode; phase: number }[] = [];
  private foam: Mesh | null = null;
  private spout = 0;
  protected buddySpots: Record<string, Vector3> = {
    menu: new Vector3(2.6, 0, -1.6),
    sea: new Vector3(-14.8, 0, 1),
    fish: new Vector3(-4.8, 0, 5.4),
    clean: new Vector3(6, 0, 0.4),
  };

  constructor(host: EngineHost, ctx: WorldHost, buddy: HeroId) {
    super(host, ctx, buddy, 'ocean', '#7FD6FF');
    this.scene.fogColor = Color3.FromHexString('#CFF4FF');
    this.buildWorld();
    this.buildCast(buddy);
    this.stage.mats.freezeAll();
    this.setCamera(SHOTS.menu);
  }

  protected shot(mode: string): CamShot {
    return SHOTS[mode] ?? SHOTS.menu;
  }

  protected talker(): Actor | null {
    return this.shelly;
  }

  // ------------------------------------------------------------- props

  /** A chubby cartoon fish seen side-on, facing left. */
  private fishMesh(name: string, colour: string, parent: TransformNode, s = 1): void {
    const b = new PropBatch(this.scene);
    b.ball(colour, 0, 0, 0, 1.25 * s, 0.9 * s, 0.6 * s, 16);
    b.ball('#FFFFFF', -0.12 * s, -0.16 * s, -0.12 * s, 0.7 * s, 0.4 * s, 0.4 * s, 12);
    const tail = b.cyl(colour, 0.72 * s, 0, 0, 0, 0.7 * s, 0.5 * s, 3);
    tail.rotation.z = -Math.PI / 2;
    tail.scaling.z = 0.3;
    const fin = b.cyl(colour, 0, 0.44 * s, 0.02, 0, 0.4 * s, 0.3 * s, 3);
    fin.scaling.z = 0.25;
    b.ball('#FFFFFF', -0.36 * s, 0.12 * s, -0.24 * s, 0.26 * s);
    b.ball('#2A1E3B', -0.4 * s, 0.12 * s, -0.34 * s, 0.13 * s);
    b.ball('#FFFFFF', -0.43 * s, 0.16 * s, -0.4 * s, 0.05 * s);
    b.ball('#FF9EBB', -0.3 * s, -0.08 * s, -0.27 * s, 0.12 * s, 0.07 * s, 0.04 * s);
    for (let i = 0; i < 3; i++) b.ball('#FFFFFF', 0.1 + i * 0.16 * s, 0.05 * s, -0.27 * s, 0.07 * s, 0.32 * s, 0.03).rotation.z = 0.2;
    b.merge(name, this.stage.mats, { ao: false, parent, emissive: 0.08 });
  }

  private starfishMesh(parent: TransformNode): void {
    const b = new PropBatch(this.scene);
    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 2 + (i * Math.PI * 2) / 5;
      const arm = b.ball('#FF9F5A', Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0, 0.36, 0.72, 0.26, 10);
      arm.rotation.z = a - Math.PI / 2;
      b.ball('#FFD2A8', Math.cos(a) * 0.5, Math.sin(a) * 0.5, -0.1, 0.08);
    }
    b.ball('#FF9F5A', 0, 0, 0, 0.62, 0.62, 0.3, 14);
    for (const side of [-1, 1]) {
      b.ball('#FFFFFF', side * 0.12, 0.08, -0.13, 0.16);
      b.ball('#2A1E3B', side * 0.12, 0.08, -0.2, 0.08);
      b.ball('#FF9EBB', side * 0.2, -0.06, -0.14, 0.08, 0.05, 0.03);
    }
    b.torus('#2A1E3B', 0, -0.08, -0.15, 0.12, 0.02).rotation.x = 1.3;
    b.merge('starfish', this.stage.mats, { ao: false, parent, emissive: 0.08 });
  }

  private whaleMesh(parent: TransformNode): void {
    const b = new PropBatch(this.scene);
    b.ball('#5DA9FF', 0, 0, 0, 2.6, 1.6, 1.5, 20);
    b.ball('#DDF0FF', -0.3, -0.35, -0.3, 1.8, 0.9, 1, 16);
    const tail = b.ball('#5DA9FF', 1.5, 0.35, 0, 0.9, 0.3, 0.6, 10);
    tail.rotation.z = 0.6;
    b.ball('#5DA9FF', 1.9, 0.75, 0.25, 0.6, 0.18, 0.5, 10);
    b.ball('#5DA9FF', 1.9, 0.75, -0.25, 0.6, 0.18, 0.5, 10);
    b.ball('#FFFFFF', -0.8, 0.25, -0.55, 0.34);
    b.ball('#2A1E3B', -0.84, 0.25, -0.68, 0.18);
    b.ball('#FFFFFF', -0.88, 0.3, -0.75, 0.06);
    b.ball('#FF9EBB', -0.6, -0.05, -0.68, 0.22, 0.12, 0.05);
    b.torus('#2A1E3B', -1.05, -0.12, -0.42, 0.3, 0.035).rotation.y = 0.9;
    b.merge('whale', this.stage.mats, { ao: false, parent, emissive: 0.08 });
  }

  private jellyMesh(parent: TransformNode): void {
    const b = new PropBatch(this.scene);
    b.ball('#FF9CD0', 0, 0.3, 0, 1.1, 0.9, 1.1, 18);
    b.ball('#FFD1EA', 0, 0.05, 0, 1.15, 0.2, 1.15, 16);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.cyl(i % 2 ? '#FFB8DE' : '#C9A2FF', Math.cos(a) * 0.32, -0.38, Math.sin(a) * 0.32, 0.06, 0.1, 0.8, 6);
    }
    for (const side of [-1, 1]) {
      b.ball('#FFFFFF', side * 0.18, 0.36, -0.42, 0.18);
      b.ball('#2A1E3B', side * 0.18, 0.36, -0.5, 0.09);
    }
    b.torus('#2A1E3B', 0, 0.16, -0.5, 0.14, 0.02).rotation.x = 1.3;
    b.merge('jelly', this.stage.mats, { ao: false, parent, emissive: 0.35 });
  }

  private palm(b: PropBatch, x: number, z: number, s: number, lean: number): void {
    for (let i = 0; i < 6; i++) b.cyl(i % 2 ? '#B9875A' : '#A57448', x + lean * i * 0.12 * s, 0.4 * s + i * 0.62 * s, z, 0.34 * s, 0.4 * s, 0.66 * s, 10);
    const tx = x + lean * 0.72 * s;
    const ty = 4.1 * s;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const leaf = b.ball(i % 2 ? '#43B85C' : '#5CCB6B', tx + Math.cos(a) * 1.1 * s, ty - 0.25 * s, z + Math.sin(a) * 1.1 * s, 2.4 * s, 0.22 * s, 0.7 * s, 10);
      leaf.rotation.y = -a;
      leaf.rotation.z = -0.35;
    }
    for (let i = 0; i < 3; i++) b.ball('#7A4A2A', tx + Math.cos(i * 2) * 0.25 * s, ty - 0.35 * s, z + Math.sin(i * 2) * 0.25 * s, 0.34 * s);
  }

  // ------------------------------------------------------------- scenery

  private buildWorld(): void {
    const { scene, mats } = this.stage;
    islandGround(scene, mats, 28, { grass: '#FBE7B0', grass2: '#F3D58F' });
    const b = new PropBatch(scene);
    // Lagoon for the fish game, with a rim of pebbles.
    b.cyl('#BDF2FF', FISH_C.x, 0.04, FISH_C.z, 11.6, 12, 0.06, 36);
    b.cyl('#3FC7E8', FISH_C.x, 0.06, FISH_C.z, 10.4, 10.4, 0.06, 36);
    b.cyl('#29B0D8', FISH_C.x, 0.07, FISH_C.z, 6, 6, 0.06, 30);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      b.ball(['#C9C3D8', '#F2E6D0', '#FFB8C8'][i % 3], FISH_C.x + Math.cos(a) * 5.7, 0.12, FISH_C.z + Math.sin(a) * 5.7, 0.8, 0.36, 0.6, 8);
    }
    // Tide pool where the sea friends live.
    b.cyl('#BDF2FF', SEA_C.x, 0.04, SEA_C.z + 1.6, 6.4, 6.6, 0.06, 30);
    b.cyl('#5ED3F0', SEA_C.x, 0.06, SEA_C.z + 1.6, 5.6, 5.6, 0.06, 30);
    // Coral and seaweed.
    const coral: [number, number, string][] = [[-6, 13, '#FF7EB6'], [5.6, 13.5, '#FF9F5A'], [-4, 15, '#B98CFF'], [3.4, 15.4, '#FF5D73'], [-13.4, 6.8, '#FF7EB6'], [-6.6, 6.6, '#FFC233']];
    for (const [x, z, c] of coral) {
      for (let k = 0; k < 4; k++) {
        const br = b.cyl(c, x + (k - 1.5) * 0.25, 0.5 + (k % 2) * 0.2, z, 0.12, 0.2, 1 + (k % 3) * 0.4, 8);
        br.rotation.z = (k - 1.5) * 0.35;
        b.ball(c, x + (k - 1.5) * 0.45, 1.1 + (k % 2) * 0.4, z, 0.3);
      }
    }
    // Shells and starfish dotted on the sand.
    for (let i = 0; i < 26; i++) {
      const a = i * 2.39996;
      const r = 8 + (i % 8) * 2.3;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r * 0.8 + 2;
      if (Math.hypot(x - SEA_C.x, z - SEA_C.z) < 6.5 || Math.hypot(x - CLEAN_C.x, z - CLEAN_C.z) < 5.5 || Math.hypot(x - FISH_C.x, z - FISH_C.z) < 6.5) continue;
      if (i % 3 === 0) rock(b, x, z, 0.7);
      else b.ball(['#FFFFFF', '#FFC9D6', '#FFE6A8'][i % 3], x, 0.12, z, 0.5, 0.25, 0.45, 8);
    }
    // Palm trees.
    const palms: [number, number, number, number][] = [[-20, 10, 1.1, 1], [-18, 15, 0.9, -1], [19, 11, 1.1, -1], [21, 4, 0.95, 1], [-22, 0, 0.9, 1], [14, 17, 1, 1]];
    palms.forEach(([x, z, s, l]) => this.palm(b, x, z, s, l));
    // Beach umbrella and towel by the menu spot.
    b.cyl('#FFFFFF', -4.6, 1.5, -1.8, 0.1, 0.1, 3, 8);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const seg = b.cyl(i % 2 ? '#FF5D73' : '#FFFFFF', -4.6 + Math.cos(a) * 0.6, 3, -1.8 + Math.sin(a) * 0.6, 0, 1.6, 0.6, 3);
      seg.rotation.y = -a;
    }
    b.box('#3A86FF', -4.2, 0.04, -0.6, 1.6, 0.04, 2.6);
    b.box('#FFFFFF', -4.2, 0.05, -0.6, 1.6, 0.04, 0.5);
    // Sandcastle.
    b.cyl('#F1C979', 5.4, 0.5, -2.4, 1.6, 1.8, 1, 8);
    for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) b.cyl('#F1C979', 5.4 + dx, 0.9, -2.4 + dz, 0.6, 0.6, 1.8, 8);
    b.cyl('#FF5D73', 5.4, 1.6, -2.4, 0, 0.5, 0.4, 3);
    b.merge('beach', mats);

    // Recycling bin.
    this.bin = new TransformNode('bin', scene);
    this.bin.position.set(CLEAN_C.x + 3.4, 0, CLEAN_C.z + 1.6);
    const bb = new PropBatch(scene);
    bb.cyl('#2EC27E', 0, 0.8, 0, 1.5, 1.3, 1.6, 20);
    bb.torus('#1E9E62', 0, 1.6, 0, 1.5, 0.12, 20);
    for (let i = 0; i < 3; i++) {
      const arr = bb.cyl('#FFFFFF', Math.cos(i * 2.1) * 0.22, 0.9 + Math.sin(i * 2.1) * 0.22, -0.76, 0, 0.24, 0.06, 3);
      arr.rotation.x = Math.PI / 2;
      arr.rotation.y = i * 2.1;
    }
    bb.merge('binBody', mats, { parent: this.bin });
    this.binLid = new TransformNode('binLid', scene);
    this.binLid.parent = this.bin;
    this.binLid.position.set(0, 1.66, 0.7);
    const lb = new PropBatch(scene);
    lb.cyl('#28B36F', 0, 0, -0.7, 1.6, 1.6, 0.16, 20);
    lb.box('#FFFFFF', 0, 0.12, -0.7, 0.5, 0.1, 0.16);
    lb.merge('binLidMesh', mats, { parent: this.binLid });

    // Station targets for the menu.
    const stations: [GameId, Vector3, number][] = [
      ['sea', SEA_C.add(new Vector3(0, 1.2, 1)), 9],
      ['fish', FISH_C.add(new Vector3(0, 1.2, 0)), 9],
      ['clean', CLEAN_C.add(new Vector3(0, 1.2, 0.6)), 8],
    ];
    for (const [id, p, d] of stations) {
      const node = new TransformNode(`station_${id}`, scene);
      node.position.copyFrom(p);
      const proxy = pickProxy(scene, `stationPick_${id}`, d, node);
      proxy.metadata = { station: id };
      this.stationProxies.push(proxy);
    }

    // Fish leaping out of the far sea, seagulls and a foam ring.
    for (let i = 0; i < 4; i++) {
      const node = new TransformNode(`leaper${i}`, scene);
      this.fishMesh(`leaperMesh${i}`, ['#FF9F5A', '#FFC233', '#7FD8FF', '#FF7EB6'][i], node, 0.9);
      const a = Math.PI * (0.25 + i * 0.17);
      this.leapers.push({ node, phase: i * 1.7, x: Math.cos(a) * 36, z: Math.sin(a) * 36 });
    }
    for (let i = 0; i < 3; i++) {
      const node = new TransformNode(`gull${i}`, scene);
      const gb = new PropBatch(scene);
      gb.ball('#FFFFFF', -0.4, 0, 0, 0.8, 0.07, 0.24, 6).rotation.z = 0.3;
      gb.ball('#FFFFFF', 0.4, 0, 0, 0.8, 0.07, 0.24, 6).rotation.z = -0.3;
      gb.ball('#FFC233', 0, -0.02, -0.18, 0.1);
      gb.merge(`gullMesh${i}`, mats, { ao: false, parent: node, emissive: 0.4 });
      this.gulls.push({ node, phase: i * 2.1 });
    }
    const fb = new PropBatch(scene);
    fb.torus('#FFFFFF', 0, 0, 0, 57, 0.5, 64);
    this.foam = fb.merge('foam', mats, { ao: false, emissive: 0.7 });
    if (this.foam) this.foam.position.y = -0.45;
    this.addClouds(5, 15);
  }

  private seaSpot(id: SeaId): Vector3 {
    const spots: Record<SeaId, [number, number, number]> = {
      whale: [-10, 0.5, 7.4],
      jellyfish: [-12.6, 1.6, 5.8],
      fish: [-7.4, 1.2, 5.8],
      crab: [-13.8, 0, 2],
      starfish: [-10, 0.9, 1.6],
      octopus: [-6.2, 0, 2],
    };
    const [x, y, z] = spots[id];
    return new Vector3(x, y, z);
  }

  private buildCast(buddy: HeroId): void {
    const { scene, mats, low } = this.stage;
    const shelly = buildCreature(scene, mats, 'turtle', !low, 1.3);
    this.shelly = this.actor(shelly, -1.6, 0, 4.2);
    const sp = pickProxy(scene, 'pickShelly', 2.6, shelly.root, 1);
    sp.metadata = { actor: 'shelly' };
    for (const id of SEA_IDS) {
      const at = this.seaSpot(id);
      let prop: Prop;
      if (id === 'crab' || id === 'octopus') {
        const rig = buildCreature(scene, mats, id, !low, id === 'crab' ? 0.95 : 1);
        const actor = this.actor(rig, at.x, at.y, at.z);
        prop = { id, node: rig.root, base: at, wiggle: 0, phase: 0, hint: 0, actor };
      } else {
        const node = new TransformNode(`sea_${id}`, scene);
        node.position.copyFrom(at);
        if (id === 'fish') this.fishMesh('seaFish', '#FFC233', node, 1.1);
        else if (id === 'starfish') this.starfishMesh(node);
        else if (id === 'whale') this.whaleMesh(node);
        else this.jellyMesh(node);
        prop = { id, node, base: at, wiggle: 0, phase: SEA_IDS.indexOf(id) * 1.3, hint: 0 };
      }
      const proxy = pickProxy(scene, `seaPick_${id}`, id === 'whale' ? 3.4 : 2.3, prop.node, id === 'crab' || id === 'octopus' ? 0.8 : 0);
      proxy.metadata = { sea: id };
      this.friends.push(prop);
    }
    // Rubbish to clean up (hidden until the game starts).
    const junkSpots: [number, number, number][] = [[-3.2, 0.3, -1], [-1.4, 0.3, 2.2], [0.6, 0.3, -1.8], [2.2, 0.3, 1.2], [-3.8, 0.3, 2.6], [1.4, 0.3, 3.6]];
    junkSpots.forEach(([x, y, z], i) => {
      const node = new TransformNode(`junk${i}`, scene);
      node.position.set(CLEAN_C.x + x, y, CLEAN_C.z + z);
      const jb = new PropBatch(scene);
      const kind = i % 3;
      if (kind === 0) {
        const bottle = jb.cyl('#8FE3B0', 0, 0, 0, 0.42, 0.42, 1, 12);
        bottle.rotation.z = Math.PI / 2;
        const neck = jb.cyl('#8FE3B0', -0.62, 0.05, 0, 0.18, 0.3, 0.3, 10);
        neck.rotation.z = Math.PI / 2;
        const cap = jb.cyl('#3A86FF', -0.82, 0.05, 0, 0.2, 0.2, 0.12, 10);
        cap.rotation.z = Math.PI / 2;
      } else if (kind === 1) {
        const can = jb.cyl('#FF5D73', 0, 0, 0, 0.44, 0.44, 0.7, 14);
        can.rotation.x = 0.4;
        jb.torus('#DDDDE8', 0, 0.34, -0.12, 0.4, 0.05, 14).rotation.x = 0.4;
      } else {
        jb.ball('#F4F7FF', 0, 0, 0, 0.9, 0.5, 0.7, 8);
        jb.ball('#E4ECFF', 0.25, 0.12, -0.1, 0.5, 0.4, 0.4, 8);
      }
      jb.merge(`junkMesh${i}`, mats, { ao: false, parent: node, emissive: 0.1 });
      const proxy = pickProxy(scene, `junkPick${i}`, 1.9, node);
      proxy.metadata = { junk: i };
      node.setEnabled(false);
      this.junk.push({ node, home: node.position.clone(), from: node.position.clone(), t: 0, state: 'gone' });
    });
    this.setBuddy(buddy);
  }

  // ------------------------------------------------------------- Sea Friends

  private async greet(p: Prop): Promise<void> {
    p.wiggle = 1;
    p.actor?.anim.play(p.id === 'crab' ? 'hop' : 'celebrate', 1.3);
    this.ctx.sfx(p.id === 'whale' ? 'splash' : 'chime');
    this.stage.particles.burst(p.id === 'whale' || p.id === 'fish' ? 'splash' : 'sparkle', p.node.position.add(new Vector3(0, 1.6, -0.4)), 16, '#FFFFFF', '#7FD8FF');
    if (p.id === 'whale') this.spout = 1.6;
    const fresh = this.mode === 'sea' && !this.met.has(p.id as SeaId);
    if (this.mode === 'sea') this.met.add(p.id as SeaId);
    await this.ctx.say(`sea_${p.id}`);
    if (fresh && this.mode === 'sea' && this.met.size === SEA_IDS.length) {
      const token = this.roundToken;
      this.stage.particles.confetti(SEA_C.add(new Vector3(0, 2, 0)));
      this.ctx.sfx('celebrate');
      await this.ctx.say('sea_all');
      if (token === this.roundToken) this.finish('sea', 3);
    }
  }

  // ------------------------------------------------------------- Colour Fish

  private disposeFish(): void {
    this.fish.forEach((f) => f.node.dispose());
    this.fish = [];
  }

  private async fishQuestionStart(): Promise<void> {
    const token = this.roundToken;
    this.disposeFish();
    this.misses = 0;
    const target = this.queue[this.q];
    this.target = target;
    const cols = fishQuestion(this.ctx.roundsDone('fish'), this.rng, target);
    const gap = cols.length === 3 ? 2.6 : 2.2;
    cols.forEach((c, i) => {
      const node = new TransformNode(`fish_${c}`, this.scene);
      const base = new Vector3(FISH_C.x + (i - (cols.length - 1) / 2) * gap, 1.1, FISH_C.z - 1.6 + (i % 2) * 0.8);
      node.position.set(base.x, -1.2, base.z);
      this.fishMesh(`fishMesh_${c}`, COLOUR_WORDS[c].hex, node, 1.25);
      if (i % 2) node.rotation.y = Math.PI;
      const proxy = pickProxy(this.scene, `fishPick_${c}`, 2.2, node);
      proxy.metadata = { fish: c };
      this.fish.push({ id: c, node, base, wiggle: 0, phase: i * 1.1, hint: 0 });
    });
    this.ctx.sfx('splash');
    this.stage.particles.burst('splash', FISH_C.add(new Vector3(0, 0.4, -1.2)), 30, '#FFFFFF', '#7FD8FF');
    if (!(await this.wait(800, token))) return;
    // Children may answer while the prompt is still being spoken.
    this.busy = false;
    void this.ctx.say(['fish_prompt', `col_${target}`], 0.15);
  }

  private async tapFish(f: Prop): Promise<void> {
    if (this.busy) return;
    const token = this.roundToken;
    if (f.id === this.target) {
      this.busy = true;
      if (this.misses === 0) this.firstTry++;
      f.wiggle = 1.6;
      this.buddy.anim.play('celebrate', 1.2);
      this.shelly.anim.play('hop', 1.2);
      this.ctx.sfx('chime');
      this.stage.particles.burst('splash', f.node.position.add(new Vector3(0, 0.2, 0)), 34, '#FFFFFF', COLOUR_WORDS[f.id as ColourId].hex);
      await this.ctx.say(`col_${f.id}`);
      if (token !== this.roundToken) return;
      await this.ctx.praise();
      if (token !== this.roundToken) return;
      this.q++;
      if (this.q >= this.queue.length) return this.finish('fish', starsFor(this.firstTry, this.queue.length));
      void this.fishQuestionStart();
    } else {
      this.misses++;
      f.wiggle = 1;
      this.ctx.sfx('soft');
      await this.ctx.say(`col_${f.id}`);
      if (token !== this.roundToken) return;
      if (this.misses >= 2) {
        const t = this.fish.find((x) => x.id === this.target);
        if (t) t.hint = 4;
      }
      await this.ctx.say('try_again');
      if (token === this.roundToken) void this.ctx.say(['fish_prompt', `col_${this.target}`], 0.15);
    }
  }

  // ------------------------------------------------------------- Clean the Sea

  private tapJunk(i: number): void {
    const j = this.junk[i];
    if (j.state !== 'idle') return;
    j.state = 'fly';
    j.t = 0;
    j.from = j.node.position.clone();
    this.ctx.sfx('whoosh');
  }

  private async junkLanded(j: Junk): Promise<void> {
    j.state = 'gone';
    j.node.setEnabled(false);
    this.cleaned++;
    this.binPop = 1;
    this.ctx.sfx('pop');
    this.ctx.bigNumber(this.cleaned, '#2EC27E');
    this.stage.particles.burst('sparkle', this.bin.position.add(new Vector3(0, 2, 0)), 14, '#FFFFFF', '#8FE3B0');
    const token = this.roundToken;
    await this.ctx.say(`num_${this.cleaned}`);
    if (token !== this.roundToken) return;
    if (this.cleaned === this.junk.length) {
      this.busy = true;
      this.shelly.anim.play('celebrate', 2);
      this.stage.particles.confetti(CLEAN_C.add(new Vector3(0, 2, 0)));
      this.leapers.forEach((l) => (l.phase = -this.time * 0.9));
      await this.ctx.say('clean_done');
      if (token === this.roundToken) this.finish('clean', 3);
    } else if (this.cleaned === 3) {
      void this.ctx.say('clean_more');
    }
  }

  // ------------------------------------------------------------- modes

  async enter(first: boolean): Promise<void> {
    this.setMode('menu');
    this.setCamera({ pos: new Vector3(0, 24, -40), target: new Vector3(0, 0, 8) });
    this.flyTo(SHOTS.menu, 2.2);
    this.shelly.anim.play('wave', 1.6);
    this.buddy.anim.play('hop');
    this.spout = 1.6;
    await new Promise((r) => setTimeout(r, 900));
    this.ctx.sfx('splash');
    await this.ctx.say(first ? ['ocean_intro', 'ocean_menu'] : ['ocean_menu'], 0.3);
  }

  setMode(mode: string): void {
    super.setMode(mode);
    this.stationProxies.forEach((p) => (p.isPickable = mode === 'menu'));
    this.shelly.home.copyFrom(mode === 'sea' ? new Vector3(-5.6, 0, -0.6) : mode === 'fish' ? new Vector3(4.6, 0, 5.4) : mode === 'clean' ? new Vector3(14.4, 0, 1.4) : new Vector3(-1.6, 0, 4.2));
  }

  protected clearGame(): void {
    this.disposeFish();
    this.junk.forEach((j) => {
      j.state = 'gone';
      j.node.setEnabled(false);
    });
    this.target = null;
  }

  async startGame(game: GameId): Promise<void> {
    if (game !== 'sea' && game !== 'fish' && game !== 'clean') return;
    this.setMode(game);
    this.busy = true;
    const token = this.roundToken;
    this.q = 0;
    this.firstTry = 0;
    if (!(await this.wait(1000, token))) return;
    if (game === 'sea') {
      this.met.clear();
      this.busy = false;
      await this.ctx.say('sea_intro');
    } else if (game === 'fish') {
      this.queue = shuffle(FISH_COLOURS, this.rng).slice(0, 5);
      await this.ctx.say('fish_intro');
      if (token === this.roundToken) void this.fishQuestionStart();
    } else {
      this.cleaned = 0;
      this.junk.forEach((j, i) => {
        j.node.setEnabled(true);
        j.state = 'idle';
        j.node.position.copyFrom(j.home);
        j.from = j.home.clone();
        j.node.scaling.setAll(1);
        j.t = i;
      });
      this.busy = false;
      await this.ctx.say('clean_intro');
    }
  }

  private finish(game: GameId, stars: number): void {
    this.busy = true;
    this.ctx.sfx('celebrate');
    this.stage.particles.confetti(this.shot(game).target.add(new Vector3(0, 1.5, -1)));
    this.buddy.anim.play('celebrate', 2);
    this.shelly.anim.play('celebrate', 2);
    this.ctx.roundDone(game, stars);
  }

  repeatPrompt(): void {
    if (this.mode === 'menu') void this.ctx.say('ocean_menu');
    else if (this.mode === 'sea') void this.ctx.say('sea_intro');
    else if (this.mode === 'fish' && this.target) void this.ctx.say(['fish_prompt', `col_${this.target}`], 0.15);
    else if (this.mode === 'clean') void this.ctx.say('clean_intro');
  }

  // ------------------------------------------------------------- input

  protected onTap(x: number, y: number): void {
    if (this.cam) return;
    const meta = (this.pick(x, y)?.pickedMesh as Mesh | undefined)?.metadata;
    if (!meta) return;
    if (meta.station && this.mode === 'menu') {
      this.ctx.sfx('whoosh');
      void this.startGame(meta.station as GameId);
    } else if (meta.sea && (this.mode === 'sea' || this.mode === 'menu')) {
      void this.greet(this.friends.find((f) => f.id === meta.sea)!);
    } else if (meta.fish && this.mode === 'fish') {
      const f = this.fish.find((ff) => ff.id === meta.fish);
      if (f) void this.tapFish(f);
    } else if (meta.junk !== undefined && this.mode === 'clean') {
      this.tapJunk(meta.junk as number);
    } else if (meta.actor === 'shelly') {
      this.shelly.anim.play(Math.random() > 0.5 ? 'wave' : 'celebrate', 1.3);
      this.ctx.sfx('splash');
      this.stage.particles.burst('splash', this.shelly.rig.root.position.add(new Vector3(0, 2, -0.6)), 16, '#FFFFFF', '#7FD8FF');
      if (this.mode === 'menu') void this.ctx.say('shelly_hello');
    } else if (meta.actor === 'buddy') {
      this.buddy.anim.play(Math.random() > 0.5 ? 'wave' : 'celebrate', 1.3);
      this.ctx.sfx('boing');
    }
  }

  // ------------------------------------------------------------- frame

  protected update(dt: number): void {
    const t = this.time;
    for (const p of this.friends) {
      p.wiggle = Math.max(0, p.wiggle - dt * 1.2);
      if (p.actor) continue;
      const bob = p.id === 'whale' ? Math.sin(t * 0.9) * 0.12 : p.id === 'jellyfish' ? Math.sin(t * 1.6 + p.phase) * 0.35 : Math.sin(t * 2 + p.phase) * 0.15;
      p.node.position.y = p.base.y + bob + Math.sin(p.wiggle * 9) * p.wiggle * 0.4;
      const sq = 1 + Math.sin(p.wiggle * 14) * p.wiggle * 0.15;
      p.node.scaling.set(sq, 2 - sq, sq);
      if (p.id === 'starfish') p.node.rotation.z = Math.sin(t * 1.1) * 0.15 + p.wiggle * Math.PI * 2;
      if (p.id === 'fish') p.node.rotation.z = Math.sin(t * 3) * 0.12;
      if (p.id === 'jellyfish') p.node.scaling.y *= 1 + Math.sin(t * 3.2) * 0.06;
    }
    // The whale spouts now and then.
    this.spout -= dt;
    const whale = this.friends.find((f) => f.id === 'whale');
    if (whale && this.spout > 0 && Math.floor(this.spout * 10) % 3 === 0) {
      this.stage.particles.burst('splash', whale.node.position.add(new Vector3(-0.6, 1.4, 0)), 3, '#FFFFFF', '#BDEBFF');
    }
    if (this.spout < -7) this.spout = 1.2;
    // Colour fish leap and splash in the lagoon.
    for (const f of this.fish) {
      f.wiggle = Math.max(0, f.wiggle - dt * 1.1);
      f.hint = Math.max(0, f.hint - dt);
      const p = f.node.position;
      if (p.y < f.base.y - 0.05 && f.wiggle === 0) p.y = Math.min(f.base.y, p.y + dt * 5);
      else p.y = f.base.y + Math.abs(Math.sin(t * 2 + f.phase)) * 0.35 + Math.sin(f.wiggle * Math.PI) * 1.6;
      f.node.rotation.z = Math.sin(t * 4 + f.phase) * 0.1 + f.wiggle * 0.6 * Math.sin(t * 18);
      f.node.scaling.setAll(1 + (f.hint > 0 ? Math.abs(Math.sin(t * 6)) * 0.18 : 0));
    }
    // Rubbish bobs, then flies to the bin when tapped.
    for (const j of this.junk) {
      if (j.state === 'idle') {
        j.node.rotation.z = Math.sin(t * 1.5 + j.t) * 0.15;
        j.node.position.y = j.from.y + Math.sin(t * 1.8 + j.t) * 0.08;
      } else if (j.state === 'fly') {
        j.t += dt / 0.7;
        const k = Math.min(1, j.t);
        const to = this.bin.position.add(new Vector3(0, 1.8, 0));
        j.node.position = Vector3.Lerp(j.from, to, k);
        j.node.position.y += Math.sin(k * Math.PI) * 3;
        j.node.rotation.z += dt * 10;
        j.node.scaling.setAll(1 - k * 0.5);
        if (k >= 1) void this.junkLanded(j);
      }
    }
    this.binPop = Math.max(0, this.binPop - dt * 2);
    this.binLid.rotation.x = -Math.sin(this.binPop * Math.PI) * 1.1;
    this.bin.scaling.set(1 + this.binPop * 0.12, 1 - this.binPop * 0.1, 1 + this.binPop * 0.12);
    // Ambient life: far fish leap, gulls glide, foam breathes.
    for (const l of this.leapers) {
      const k = ((t * 0.5 + l.phase) % 4) / 1.2;
      if (k <= 1) {
        l.node.setEnabled(true);
        l.node.position.set(l.x + (k - 0.5) * 3, -0.5 + Math.sin(k * Math.PI) * 3, l.z);
        l.node.rotation.z = (0.5 - k) * 2;
      } else l.node.setEnabled(false);
    }
    this.gulls.forEach((g, i) => {
      const a = t * 0.15 + g.phase;
      g.node.position.set(Math.cos(a) * (20 + i * 4), 13 + i + Math.sin(t + i) * 0.4, 8 + Math.sin(a) * 12);
      g.node.rotation.y = -a;
      g.node.scaling.y = 0.6 + Math.abs(Math.sin(t * 4 + i)) * 0.7;
    });
    if (this.foam) this.foam.scaling.set(1 + Math.sin(t * 0.8) * 0.015, 1, 1 + Math.sin(t * 0.8) * 0.015);
  }

  // ------------------------------------------------------------- tests

  debug(): { mode: string; target: string | null; q: number; cleaned: number; items: { id: string; x: number; y: number }[] } {
    const items: { id: string; x: number; y: number }[] = [];
    if (this.mode === 'menu') this.stationProxies.forEach((p) => items.push({ id: p.metadata.station, ...projectToScreen(this.scene, p.getAbsolutePosition()) }));
    if (this.mode === 'sea') this.friends.forEach((f) => items.push({ id: `sea_${f.id}`, ...projectToScreen(this.scene, f.node.position.add(new Vector3(0, f.actor ? 0.8 : 0, 0))) }));
    if (this.mode === 'fish') this.fish.forEach((f) => items.push({ id: `fish_${f.id}`, ...projectToScreen(this.scene, f.node.position) }));
    if (this.mode === 'clean') this.junk.forEach((j, i) => j.state === 'idle' && items.push({ id: `junk${i}`, ...projectToScreen(this.scene, j.node.position) }));
    return { mode: this.mode, target: this.target, q: this.q, cleaned: this.cleaned, items };
  }
}
