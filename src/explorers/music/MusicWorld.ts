/**
 * Music and Dance World: Kiki the parrot's open-air concert park.
 *  - Copy the Beat (drums): Kiki plays a short beat on three drums; the
 *    child copies it. After a slip the next drum glows to help.
 *  - Rainbow Xylophone (xylo): tap the sparkling bar to play "Twinkle,
 *    Twinkle". Any other bar still plays its note (free play).
 *  - Dance Party (dance): Kiki calls a move, the child taps its pad and the
 *    whole cast dances. A different pad still makes everyone dance.
 */
import type { HeroId } from '../../core/types';
import { Color3, CreateBox, CreateCylinder, Mesh, StandardMaterial, TransformNode, Vector3 } from '../../engine/babylon';
import type { EngineHost } from '../../engine/EngineHost';
import { createShapeMesh, type PuffyShape } from '../../engine/shapes';
import { projectToScreen } from '../hub/HubScene';
import type { GameId } from '../store/progress';
import { BaseWorld, starsFor, type Actor, type CamShot, type WorldHost } from '../worlds/BaseWorld';
import { buildCreature } from '../worlds/creatures';
import { flower, islandGround, pickProxy, PropBatch, tree } from '../worlds/kit';

const DRUMS_C = new Vector3(-10, 0, 4);
const XYLO_C = new Vector3(0, 0, 10);
const DANCE_C = new Vector3(10, 0, 3.5);

const SHOTS: Record<string, CamShot> = {
  menu: { pos: new Vector3(0, 10, -20), target: new Vector3(0, 1.6, 4) },
  drums: { pos: new Vector3(-10, 5, -5), target: new Vector3(-10, 1.4, 4) },
  xylo: { pos: new Vector3(0, 7.2, 2.4), target: new Vector3(0, 0.6, 10.2) },
  dance: { pos: new Vector3(10, 5.6, -6.6), target: new Vector3(10, 1.6, 3.6) },
};

/** Beat lengths for one round of Copy the Beat. */
export const BEAT_LENGTHS = [2, 2, 3, 3, 4];

/** A beat of `len` hits on drums 0..2 that never repeats one drum for the whole beat. */
export function drumPattern(len: number, r: () => number): number[] {
  const out: number[] = [];
  for (let i = 0; i < len; i++) out.push(Math.floor(r() * 3) % 3);
  if (len >= 2 && out.every((d) => d === out[0])) out[len - 1] = (out[0] + 1) % 3;
  return out;
}

export const XYLO_NOTES = ['C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6'];
const XYLO_COLOURS = ['#FF4D5E', '#FF8A2A', '#FFD23F', '#5ED36A', '#2EC2B0', '#3A86FF', '#7B5CFF', '#D35CFF'];
/** "Twinkle, Twinkle" as bar indexes (C C G G A A G, F F E E D D C). */
export const TWINKLE = [0, 0, 4, 4, 5, 5, 4, 3, 3, 2, 2, 1, 1, 0];

export type DanceMove = 'jump' | 'spin' | 'wave' | 'clap';
export const DANCE_MOVES: DanceMove[] = ['jump', 'spin', 'wave', 'clap'];
const MOVE_LOOK: Record<DanceMove, { colour: string; shape: PuffyShape }> = {
  jump: { colour: '#FFC233', shape: 'triangle' },
  spin: { colour: '#FF7EB6', shape: 'circle' },
  wave: { colour: '#4DA3FF', shape: 'heart' },
  clap: { colour: '#3CCB7F', shape: 'star' },
};

/** Six dance calls, each move at least once, never the same move twice in a row. */
export function danceCalls(r: () => number): DanceMove[] {
  for (;;) {
    const out: DanceMove[] = [];
    for (let i = 0; i < 6; i++) {
      const opts = DANCE_MOVES.filter((m) => m !== out[i - 1]);
      out.push(opts[Math.floor(r() * opts.length) % opts.length]);
    }
    if (DANCE_MOVES.every((m) => out.includes(m))) return out;
  }
}

interface Drum {
  node: TransformNode;
  skin: StandardMaterial;
  base: Color3;
  hit: number;
  glow: number;
}

interface Bar {
  mesh: Mesh;
  mat: StandardMaterial;
  base: Color3;
  hit: number;
}

interface Pad {
  move: DanceMove;
  node: TransformNode;
  icon: Mesh;
  mat: StandardMaterial;
  base: Color3;
  hit: number;
  glow: number;
}

export class MusicWorld extends BaseWorld {
  private kiki!: Actor;
  private dancers: Actor[] = [];
  private spins = new Map<Actor, number>();
  private stationProxies: Mesh[] = [];
  private drums: Drum[] = [];
  private bars: Bar[] = [];
  private pads: Pad[] = [];
  private tiles: { mat: StandardMaterial; phase: number; base: Color3 }[] = [];
  private notes: { node: TransformNode; phase: number; x: number; z: number }[] = [];
  private beams: { node: TransformNode; phase: number }[] = [];
  private discoBall!: TransformNode;
  private speakers: TransformNode[] = [];
  private beatPulse = 0;
  // Game state.
  private pattern: number[] = [];
  private step = 0;
  private q = 0;
  private firstTry = 0;
  private missed = false;
  private songIdx = 0;
  private calls: DanceMove[] = [];
  protected buddySpots: Record<string, Vector3> = {
    menu: new Vector3(2.6, 0, -1.4),
    drums: new Vector3(-14.6, 0, 1.6),
    xylo: new Vector3(-5, 0, 8.2),
    dance: new Vector3(8.6, 0, 5.2),
  };

  constructor(host: EngineHost, ctx: WorldHost, buddy: HeroId) {
    super(host, ctx, buddy, 'music', '#B9A8FF');
    this.scene.fogColor = Color3.FromHexString('#F3EDFF');
    this.buildWorld();
    this.buildCast(buddy);
    this.stage.mats.freezeAll();
    this.setCamera(SHOTS.menu);
  }

  protected shot(mode: string): CamShot {
    return SHOTS[mode] ?? SHOTS.menu;
  }

  protected talker(): Actor | null {
    return this.kiki;
  }

  // ------------------------------------------------------------- scenery

  private noteMesh(b: PropBatch, colour: string, s: number): void {
    b.ball(colour, 0, 0, 0, 0.62 * s, 0.48 * s, 0.4 * s, 10);
    b.cyl(colour, 0.26 * s, 0.75 * s, 0, 0.08 * s, 0.08 * s, 1.5 * s, 6);
    b.box(colour, 0.5 * s, 1.38 * s, 0, 0.5 * s, 0.22 * s, 0.1 * s);
  }

  private glowMat(name: string, hex: string, emissive = 0.25): { mat: StandardMaterial; base: Color3 } {
    const mat = new StandardMaterial(name, this.scene);
    const base = Color3.FromHexString(hex);
    mat.diffuseColor = base.clone();
    mat.emissiveColor = base.scale(emissive);
    mat.specularColor = new Color3(0.15, 0.15, 0.15);
    return { mat, base };
  }

  private buildWorld(): void {
    const { scene, mats } = this.stage;
    islandGround(scene, mats, 28, { grass: '#A8E890', grass2: '#7FD47A' });
    const b = new PropBatch(scene);

    // Bunting over the park.
    const flags = ['#FF5D73', '#FFD23F', '#3A86FF', '#2EC27E', '#9B5DE5', '#FF9F1C'];
    for (let i = 0; i < 22; i++) {
      const x = -21 + i * 2;
      const y = 7.4 - Math.sin((i / 21) * Math.PI) * 1.4;
      const c = b.cyl(flags[i % 6], x, y, 15.5, 0, 0.55, 0.9, 3);
      c.rotation.x = Math.PI;
    }
    for (const x of [-22, 22]) b.cyl('#C48A50', x, 3.8, 15.5, 0.25, 0.25, 7.6, 8);

    // Big speakers framing the dance floor.
    // Trees and flowers around the edge.
    [[-19, 11, 1.1, 0], [-22, 3, 0.9, 1], [20, 12, 1.1, 2], [22, -3, 0.9, 3], [-6, 18, 1, 1], [7, 18, 1, 0]].forEach(([x, z, s, v]) => tree(b, x, z, s, v));
    for (let i = 0; i < 28; i++) {
      const a = i * 2.39996;
      const r = 8 + (i % 8) * 2.4;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r * 0.8 + 2;
      if (Math.hypot(x - DRUMS_C.x, z - DRUMS_C.z) < 6 || Math.hypot(x - DANCE_C.x, z - DANCE_C.z) < 7 || Math.hypot(x - XYLO_C.x, z - XYLO_C.z) < 6.5) continue;
      flower(b, x, z, i, 1.2);
    }

    // Drum stage: a round platform.
    b.cyl('#FFE3B3', DRUMS_C.x, 0.15, DRUMS_C.z + 0.6, 9, 9.4, 0.3, 28);
    b.torus('#FF9F1C', DRUMS_C.x, 0.3, DRUMS_C.z + 0.6, 9, 0.18, 28);
    // Xylophone frame.
    b.box('#C48A50', XYLO_C.x - 4.3, 0.45, XYLO_C.z, 0.4, 0.5, 4.6);
    b.box('#C48A50', XYLO_C.x + 4.3, 0.45, XYLO_C.z, 0.4, 0.5, 4.6);
    b.box('#A8743F', XYLO_C.x, 0.45, XYLO_C.z - 1.9, 8.8, 0.3, 0.3);
    b.box('#A8743F', XYLO_C.x, 0.45, XYLO_C.z + 1.9, 8.8, 0.3, 0.3);
    // Dance floor rim and speakers.
    b.box('#5B3FA8', DANCE_C.x, 0.12, DANCE_C.z + 1, 10.8, 0.24, 8.8);
    b.merge('park', mats);

    for (const [i, x] of [-4.6, 6.2].entries()) {
      const node = new TransformNode(`speaker${i}`, scene);
      node.position.set(DANCE_C.x + x, 0, DANCE_C.z + (i === 0 ? 5.6 : 3.8));
      const sb = new PropBatch(scene);
      sb.box('#3B2E5A', 0, 1.6, 0, 1.8, 3.2, 1.4);
      sb.cyl('#2A1E3B', 0, 2.3, -0.72, 1.1, 1.1, 0.06, 18).rotation.x = Math.PI / 2;
      sb.cyl('#FFD23F', 0, 2.3, -0.76, 0.32, 0.32, 0.06, 14).rotation.x = Math.PI / 2;
      sb.cyl('#2A1E3B', 0, 0.9, -0.72, 0.7, 0.7, 0.06, 16).rotation.x = Math.PI / 2;
      sb.merge(`speakerMesh${i}`, mats, { parent: node });
      this.speakers.push(node);
    }

    // Light-up dance floor tiles.
    const tileCols = ['#FF5D73', '#FFD23F', '#3A86FF', '#2EC27E', '#9B5DE5', '#FF9F1C'];
    for (let ix = 0; ix < 5; ix++) {
      for (let iz = 0; iz < 4; iz++) {
        const t = CreateBox(`tile${ix}_${iz}`, { width: 1.9, height: 0.08, depth: 1.9 }, scene);
        t.position.set(DANCE_C.x - 4 + ix * 2, 0.28, DANCE_C.z - 2.2 + iz * 2);
        const { mat, base } = this.glowMat(`tileMat${ix}_${iz}`, tileCols[(ix + iz * 2) % 6], 0.15);
        t.material = mat;
        t.isPickable = false;
        t.receiveShadows = true;
        this.tiles.push({ mat, base, phase: ix * 0.7 + iz * 1.3 });
      }
    }

    // Disco ball with coloured beams.
    this.discoBall = new TransformNode('disco', scene);
    this.discoBall.position.set(DANCE_C.x, 7.6, DANCE_C.z + 1);
    const db = new PropBatch(scene);
    db.ball('#E8ECF5', 0, 0, 0, 1.4, 1.4, 1.4, 12);
    for (let i = 0; i < 18; i++) {
      const a = i * 2.39996;
      const y = -0.6 + (i % 6) * 0.24;
      const r = Math.sqrt(Math.max(0, 0.49 - y * y));
      db.box(i % 3 === 0 ? '#FFFFFF' : '#B9C4DD', Math.cos(a) * r, y, Math.sin(a) * r, 0.2, 0.2, 0.2);
    }
    db.cyl('#8C8C9E', 0, 1.6, 0, 0.05, 0.05, 2, 6);
    db.merge('discoMesh', mats, { parent: this.discoBall, ao: false, emissive: 0.5 });
    ['#FF5D73', '#3A86FF', '#FFD23F', '#2EC27E'].forEach((c, i) => {
      const node = new TransformNode(`beam${i}`, scene);
      node.position.copyFrom(this.discoBall.position);
      const cone = CreateCylinder(`beamCone${i}`, { diameterTop: 0.3, diameterBottom: 2.4, height: 7.4, tessellation: 14 }, scene);
      cone.parent = node;
      cone.position.y = -3.7;
      const m = new StandardMaterial(`beamMat${i}`, scene);
      m.emissiveColor = Color3.FromHexString(c);
      m.diffuseColor = new Color3(0, 0, 0);
      m.disableLighting = true;
      m.alpha = 0.18;
      cone.material = m;
      cone.isPickable = false;
      this.beams.push({ node, phase: i * (Math.PI / 2) });
    });

    // Floating music notes.
    const noteCols = ['#FF5D73', '#3A86FF', '#9B5DE5', '#FF9F1C', '#2EC27E', '#FFC233'];
    for (let i = 0; i < 8; i++) {
      const node = new TransformNode(`note${i}`, scene);
      const nb = new PropBatch(scene);
      this.noteMesh(nb, noteCols[i % 6], 0.9);
      nb.merge(`noteMesh${i}`, mats, { parent: node, ao: false, emissive: 0.35 });
      const a = i * 0.8 - 2.8;
      this.notes.push({ node, phase: i * 1.3, x: Math.sin(a) * 15, z: 8 + Math.cos(a) * 9 });
    }

    // Three drums: boom, snare, tom.
    const drumDefs: [string, number, number, number][] = [['#FF5D73', 1.25, 1.5, -3], ['#FFC233', 0.95, 1.1, 0], ['#3A86FF', 1.1, 1.3, 3]];
    drumDefs.forEach(([c, r, h, x], i) => {
      const node = new TransformNode(`drum${i}`, scene);
      node.position.set(DRUMS_C.x + x, 0.3, DRUMS_C.z + (i === 1 ? -0.6 : 0.4));
      const pb = new PropBatch(scene);
      pb.cyl(c, 0, h / 2, 0, r * 2, r * 2, h, 22);
      pb.torus('#FFFFFF', 0, h, 0, r * 2, 0.1, 22);
      pb.torus('#FFFFFF', 0, 0.05, 0, r * 2, 0.1, 22);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        pb.cyl('#F4E7C8', Math.cos(a) * r * 1.01, h / 2, Math.sin(a) * r * 1.01, 0.08, 0.08, h * 0.9, 6);
      }
      pb.merge(`drumMesh${i}`, mats, { parent: node });
      const skin = CreateCylinder(`drumSkin${i}`, { diameter: r * 1.9, height: 0.06, tessellation: 22 }, scene);
      skin.parent = node;
      skin.position.y = h + 0.02;
      const { mat, base } = this.glowMat(`drumSkinMat${i}`, '#FFF8EC', 0.35);
      skin.material = mat;
      skin.isPickable = false;
      const proxy = pickProxy(scene, `drumPick${i}`, r * 2.6, node, h * 0.6);
      proxy.metadata = { drum: i };
      this.drums.push({ node, skin: mat, base, hit: 0, glow: 0 });
    });

    // Rainbow xylophone bars (longest = lowest note).
    XYLO_NOTES.forEach((_, i) => {
      const len = 4 - i * 0.24;
      const bar = CreateBox(`bar${i}`, { width: 0.88, height: 0.32, depth: len }, scene);
      bar.position.set(XYLO_C.x - 3.6 + i * 1.03, 0.82, XYLO_C.z);
      const { mat, base } = this.glowMat(`barMat${i}`, XYLO_COLOURS[i], 0.3);
      bar.material = mat;
      bar.metadata = { bar: i };
      this.stage.shadows?.addShadowCaster(bar);
      this.bars.push({ mesh: bar, mat, base, hit: 0 });
    });
    // Two mallets resting beside the frame.
    const mb = new PropBatch(scene);
    for (const [x, c] of [[5.2, '#FF5D73'], [5.9, '#3A86FF']] as [number, string][]) {
      mb.cyl('#C48A50', XYLO_C.x + x, 0.15, XYLO_C.z, 0.14, 0.14, 2.4, 8).rotation.x = Math.PI / 2;
      mb.ball(c, XYLO_C.x + x, 0.2, XYLO_C.z - 1.3, 0.5, 0.5, 0.5, 10);
    }
    mb.merge('mallets', mats);

    // Dance pads.
    DANCE_MOVES.forEach((m, i) => {
      const node = new TransformNode(`pad_${m}`, scene);
      node.position.set(DANCE_C.x - 3.3 + i * 2.2, 0.34, DANCE_C.z - 2.6);
      const disc = CreateCylinder(`padDisc_${m}`, { diameter: 1.9, height: 0.16, tessellation: 24 }, scene);
      disc.parent = node;
      const { mat, base } = this.glowMat(`padMat_${m}`, MOVE_LOOK[m].colour, 0.3);
      disc.material = mat;
      disc.isPickable = false;
      const icon = createShapeMesh(`padIcon_${m}`, scene, MOVE_LOOK[m].shape, 0.25);
      icon.parent = node;
      icon.scaling.setAll(0.9);
      icon.position.y = 0.9;
      icon.material = mat;
      icon.isPickable = false;
      const proxy = pickProxy(scene, `padPick_${m}`, 2, node, 0.6);
      proxy.metadata = { move: m };
      this.pads.push({ move: m, node, icon, mat, base, hit: 0, glow: 0 });
    });

    const stations: [GameId, Vector3, number][] = [
      ['drums', DRUMS_C.add(new Vector3(0, 1.4, 0.4)), 8],
      ['xylo', XYLO_C.add(new Vector3(0, 0.8, 0)), 8],
      ['dance', DANCE_C.add(new Vector3(0, 1.4, 1)), 9],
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
    const kiki = buildCreature(scene, mats, 'parrot', !low, 1.35);
    this.kiki = this.actor(kiki, -1.8, 0, 4.4);
    const kp = pickProxy(scene, 'pickKiki', 2.4, kiki.root, 1);
    kp.metadata = { actor: 'kiki' };
    // Two backing dancers on the dance floor.
    (['monkey', 'frog'] as const).forEach((k, i) => {
      const rig = buildCreature(scene, mats, k, !low, 0.95);
      const a = this.actor(rig, DANCE_C.x + (i === 0 ? -2.4 : 3.6), 0.3, DANCE_C.z + 2.6);
      const p = pickProxy(scene, `pickDancer${i}`, 2, rig.root, 0.9);
      p.metadata = { actor: 'dancer' };
      this.dancers.push(a);
    });
    this.setBuddy(buddy);
  }

  // ------------------------------------------------------------- drums

  private hitDrum(i: number, glow = false): void {
    const d = this.drums[i];
    if (!d) return;
    d.hit = 1;
    if (glow) d.glow = Math.max(d.glow, 0.9);
    this.ctx.drum(i);
    this.beatPulse = 1;
    this.stage.particles.burst('sparkle', d.node.position.add(new Vector3(0, 1.6, -0.4)), 6, '#FFFFFF', ['#FF5D73', '#FFC233', '#3A86FF'][i]);
  }

  private async playBeat(token: number): Promise<boolean> {
    this.busy = true;
    await this.ctx.say('drums_listen');
    if (token !== this.roundToken) return false;
    for (const d of this.pattern) {
      this.kiki.anim.play('hop', 0.5);
      this.hitDrum(d, true);
      if (!(await this.wait(650, token))) return false;
    }
    this.step = 0;
    this.busy = false;
    void this.ctx.say('drums_turn');
    return true;
  }

  private async nextBeat(token: number): Promise<void> {
    if (this.q >= BEAT_LENGTHS.length) {
      this.finish('drums', starsFor(this.firstTry, BEAT_LENGTHS.length));
      return;
    }
    this.pattern = drumPattern(BEAT_LENGTHS[this.q], this.rng);
    this.missed = false;
    if (!(await this.wait(500, token))) return;
    await this.playBeat(token);
  }

  private async tapDrum(i: number): Promise<void> {
    if (this.mode !== 'drums') return;
    if (this.busy || !this.pattern.length) {
      // Free drumming while Kiki is not waiting for an answer.
      if (!this.busy) this.hitDrum(i);
      return;
    }
    const token = this.roundToken;
    this.hitDrum(i);
    if (i === this.pattern[this.step]) {
      this.step++;
      if (this.step >= this.pattern.length) {
        this.busy = true;
        if (!this.missed) this.firstTry++;
        this.q++;
        this.buddy.anim.play('celebrate', 1.2);
        this.kiki.anim.play('celebrate', 1.2);
        this.stage.particles.confetti(DRUMS_C.add(new Vector3(0, 2.6, -0.6)));
        this.ctx.bigNumber(this.q, '#FF9F1C');
        if (!(await this.wait(400, token))) return;
        await this.ctx.praise();
        if (token === this.roundToken) await this.nextBeat(token);
      }
      return;
    }
    // A slip: listen again, then the next drum glows as a helper.
    this.busy = true;
    this.missed = true;
    if (!(await this.wait(350, token))) return;
    await this.ctx.say('drums_again');
    if (token !== this.roundToken) return;
    if (!(await this.playBeat(token))) return;
    const first = this.drums[this.pattern[0]];
    if (first) first.glow = 4;
  }

  // ------------------------------------------------------------- xylophone

  private tapBar(i: number): void {
    if (this.mode !== 'xylo') return;
    const bar = this.bars[i];
    bar.hit = 1;
    this.ctx.xylo(XYLO_NOTES[i]);
    this.stage.particles.burst('sparkle', bar.mesh.position.add(new Vector3(0, 0.6, 0)), 6, XYLO_COLOURS[i], '#FFFFFF');
    if (this.busy || this.songIdx >= TWINKLE.length) return;
    if (i !== TWINKLE[this.songIdx]) return; // Free play: every bar sings.
    this.songIdx++;
    this.beatPulse = 1;
    if (this.songIdx === 7) {
      this.kiki.anim.play('celebrate', 1);
      void this.ctx.praise();
    }
    if (this.songIdx >= TWINKLE.length) void this.songDone();
  }

  private async songDone(): Promise<void> {
    const token = this.roundToken;
    this.busy = true;
    if (!(await this.wait(500, token))) return;
    // Play the whole tune back as a reward.
    for (const n of TWINKLE) {
      this.bars[n].hit = 1;
      this.ctx.xylo(XYLO_NOTES[n]);
      if (!(await this.wait(330, token))) return;
    }
    this.stage.particles.confetti(XYLO_C.add(new Vector3(0, 2, -1)));
    await this.ctx.say('xylo_done');
    if (token === this.roundToken) this.finish('xylo', 3);
  }

  // ------------------------------------------------------------- dance

  private perform(move: DanceMove): void {
    const cast = [this.kiki, this.buddy, ...this.dancers];
    cast.forEach((a, i) => {
      setTimeout(() => {
        if (move === 'jump') a.anim.play('hop', 1);
        else if (move === 'wave') a.anim.play('wave', 1.4);
        else if (move === 'clap') a.anim.play('celebrate', 1.4);
        else {
          a.faceCam = false;
          this.spins.set(a, 0);
          a.anim.play('hop', 0.6);
        }
      }, i * 90);
    });
    const pad = this.pads.find((p) => p.move === move)!;
    pad.hit = 1;
    this.beatPulse = 1;
    this.ctx.sfx(move === 'clap' ? 'pop' : move === 'jump' ? 'boing' : move === 'spin' ? 'whoosh' : 'chime');
    this.stage.particles.burst('confetti', pad.node.position.add(new Vector3(0, 1.4, 0)), 10, MOVE_LOOK[move].colour, '#FFFFFF');
  }

  private async callMove(token: number): Promise<void> {
    if (this.q >= this.calls.length) {
      if (!(await this.wait(400, token))) return;
      this.busy = true;
      for (const m of DANCE_MOVES) {
        this.perform(m);
        if (!(await this.wait(700, token))) return;
      }
      await this.ctx.say('dance_done');
      if (token === this.roundToken) this.finish('dance', starsFor(this.firstTry, this.calls.length));
      return;
    }
    const move = this.calls[this.q];
    this.missed = false;
    this.kiki.anim.play('wave', 0.8);
    this.busy = false;
    await this.ctx.say(`dance_${move}`);
  }

  private async tapPad(move: DanceMove): Promise<void> {
    if (this.mode !== 'dance') return;
    this.perform(move);
    if (this.busy || this.q >= this.calls.length) return;
    const token = this.roundToken;
    const want = this.calls[this.q];
    if (move === want) {
      this.busy = true;
      if (!this.missed) this.firstTry++;
      this.q++;
      this.stage.particles.confetti(DANCE_C.add(new Vector3(0, 2.4, 0)));
      if (!(await this.wait(1100, token))) return;
      if (this.q % 2 === 0 && this.q < this.calls.length) await this.ctx.praise();
      if (token === this.roundToken) await this.callMove(token);
    } else {
      // Everyone still dances; the right pad glows and Kiki calls again.
      this.missed = true;
      const pad = this.pads.find((p) => p.move === want);
      if (pad) pad.glow = 4;
      if (!(await this.wait(900, token))) return;
      void this.ctx.say(`dance_${want}`);
    }
  }

  // ------------------------------------------------------------- modes

  async enter(first: boolean): Promise<void> {
    this.setMode('menu');
    this.setCamera({ pos: new Vector3(0, 24, -40), target: new Vector3(0, 0, 8) });
    this.flyTo(SHOTS.menu, 2.2);
    this.kiki.anim.play('wave', 1.6);
    this.buddy.anim.play('hop');
    this.dancers.forEach((d) => d.anim.play('celebrate', 1.6));
    await new Promise((r) => setTimeout(r, 900));
    this.ctx.sfx('chime');
    await this.ctx.say(first ? ['music_intro', 'music_menu'] : ['music_menu'], 0.3);
  }

  setMode(mode: string): void {
    super.setMode(mode);
    this.stationProxies.forEach((p) => (p.isPickable = mode === 'menu'));
    this.kiki.home.copyFrom(mode === 'drums' ? new Vector3(-5.4, 0, 2.4) : mode === 'xylo' ? new Vector3(5.2, 0, 8.4) : mode === 'dance' ? new Vector3(DANCE_C.x + 0.8, 0.3, DANCE_C.z + 3) : new Vector3(-1.8, 0, 4.4));
    // Background music rests while the child makes their own music.
    this.ctx.music(mode !== 'drums' && mode !== 'xylo');
  }

  protected clearGame(): void {
    this.pattern = [];
    this.step = 0;
    this.calls = [];
    this.songIdx = 0;
    for (const d of this.drums) d.glow = 0;
    for (const p of this.pads) p.glow = 0;
  }

  async startGame(game: GameId): Promise<void> {
    if (game !== 'drums' && game !== 'xylo' && game !== 'dance') return;
    this.setMode(game);
    this.busy = true;
    const token = this.roundToken;
    this.q = 0;
    this.firstTry = 0;
    if (!(await this.wait(1000, token))) return;
    if (game === 'drums') {
      await this.ctx.say('drums_intro');
      if (token === this.roundToken) await this.nextBeat(token);
    } else if (game === 'xylo') {
      this.songIdx = 0;
      this.busy = false;
      await this.ctx.say('xylo_intro');
    } else {
      this.calls = danceCalls(this.rng);
      await this.ctx.say('dance_intro');
      if (token === this.roundToken) await this.callMove(token);
    }
  }

  private finish(game: GameId, stars: number): void {
    this.busy = true;
    this.ctx.sfx('celebrate');
    this.stage.particles.confetti(this.shot(game).target.add(new Vector3(0, 1.5, -1)));
    this.buddy.anim.play('celebrate', 2);
    this.kiki.anim.play('celebrate', 2);
    this.ctx.roundDone(game, stars);
  }

  repeatPrompt(): void {
    if (this.mode === 'menu') void this.ctx.say('music_menu');
    else if (this.mode === 'drums') {
      const token = this.roundToken;
      if (!this.busy && this.pattern.length) void this.playBeat(token);
      else void this.ctx.say('drums_intro');
    } else if (this.mode === 'xylo') void this.ctx.say('xylo_intro');
    else if (this.mode === 'dance' && this.calls[this.q]) void this.ctx.say(`dance_${this.calls[this.q]}`);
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
    } else if (meta.drum !== undefined && this.mode === 'drums') {
      void this.tapDrum(meta.drum as number);
    } else if (meta.bar !== undefined && this.mode === 'xylo') {
      this.tapBar(meta.bar as number);
    } else if (meta.move && this.mode === 'dance') {
      void this.tapPad(meta.move as DanceMove);
    } else if (meta.actor === 'kiki') {
      this.kiki.anim.play(Math.random() > 0.5 ? 'wave' : 'celebrate', 1.3);
      this.ctx.sfx('chime');
      if (this.mode === 'menu') void this.ctx.say('kiki_hello');
    } else if (meta.actor === 'dancer') {
      this.dancers.forEach((d) => d.anim.play('celebrate', 1.3));
      this.ctx.sfx('boing');
    } else if (meta.actor === 'buddy') {
      this.buddy.anim.play(Math.random() > 0.5 ? 'wave' : 'celebrate', 1.3);
      this.ctx.sfx('boing');
    }
  }

  // ------------------------------------------------------------- frame

  protected update(dt: number): void {
    const t = this.time;
    // A steady party pulse (about 120 bpm) plus kicks from taps.
    this.beatPulse = Math.max(0, this.beatPulse - dt * 3);
    const groove = Math.pow(Math.max(0, Math.sin(t * Math.PI * 2)), 6);
    const pulse = Math.max(groove * 0.6, this.beatPulse);
    for (const d of this.drums) {
      d.hit = Math.max(0, d.hit - dt * 4);
      d.glow = Math.max(0, d.glow - dt);
      const sq = Math.sin(d.hit * Math.PI) * 0.18;
      d.node.scaling.set(1 + sq, 1 - sq, 1 + sq);
      const g = d.glow > 0 ? 0.5 + Math.abs(Math.sin(t * 7)) * 0.5 : 0;
      d.skin.emissiveColor = Color3.Lerp(d.base.scale(0.35), new Color3(1, 0.85, 0.3), Math.min(1, g + d.hit * 0.6));
    }
    const nextBar = this.mode === 'xylo' && !this.busy ? TWINKLE[this.songIdx] : -1;
    this.bars.forEach((b, i) => {
      b.hit = Math.max(0, b.hit - dt * 4);
      const lit = i === nextBar ? 0.5 + Math.abs(Math.sin(t * 6)) * 0.5 : 0;
      b.mesh.position.y = 0.82 + Math.sin(b.hit * Math.PI) * 0.25 + (i === nextBar ? 0.12 + Math.sin(t * 6) * 0.06 : 0);
      b.mat.emissiveColor = b.base.scale(0.3 + lit * 0.55 + b.hit * 0.5);
    });
    if (nextBar >= 0 && Math.floor(t * 3) !== Math.floor((t - dt) * 3)) {
      this.stage.particles.burst('sparkle', this.bars[nextBar].mesh.position.add(new Vector3(0, 0.5, 0)), 3, '#FFFFFF', XYLO_COLOURS[nextBar]);
    }
    const want = this.mode === 'dance' && !this.busy ? this.calls[this.q] : undefined;
    for (const p of this.pads) {
      p.hit = Math.max(0, p.hit - dt * 3);
      p.glow = Math.max(0, p.glow - dt);
      const lit = p.glow > 0 || p.move === want ? Math.abs(Math.sin(t * 6)) : 0;
      p.mat.emissiveColor = p.base.scale(0.3 + lit * 0.5 + p.hit * 0.5);
      // Each icon hints at its move.
      const i = p.icon;
      i.position.y = 0.9 + Math.sin(p.hit * Math.PI) * 0.5;
      if (p.move === 'jump') i.position.y += Math.abs(Math.sin(t * 3)) * 0.35;
      if (p.move === 'spin') i.rotation.y = t * 2.4;
      if (p.move === 'wave') i.rotation.z = Math.sin(t * 4) * 0.35;
      if (p.move === 'clap') i.scaling.setAll(0.9 + Math.abs(Math.sin(t * 5)) * 0.15);
      p.node.scaling.setAll(1 + (p.move === want ? Math.sin(t * 6) * 0.05 : 0));
    }
    for (const [a, s] of this.spins) {
      const ns = s + dt / 0.9;
      a.rig.root.rotation.y += dt * Math.PI * 2 / 0.9;
      if (ns >= 1) {
        this.spins.delete(a);
        a.faceCam = true;
      } else this.spins.set(a, ns);
    }
    for (const tl of this.tiles) {
      const k = 0.15 + Math.max(0, Math.sin(t * 2.2 + tl.phase)) * 0.35 + pulse * 0.3;
      tl.mat.emissiveColor = tl.base.scale(k);
    }
    this.discoBall.rotation.y = t * 0.8;
    this.beams.forEach((bm) => {
      bm.node.rotation.z = Math.sin(t * 0.9 + bm.phase) * 0.45;
      bm.node.rotation.x = Math.cos(t * 0.7 + bm.phase) * 0.35;
    });
    for (const s of this.speakers) s.scaling.set(1 + pulse * 0.05, 1 + pulse * 0.04, 1 + pulse * 0.05);
    this.notes.forEach((n) => {
      const k = (t * 0.12 + n.phase * 0.2) % 1;
      n.node.position.set(n.x + Math.sin(t + n.phase) * 0.8, 2 + k * 9, n.z);
      n.node.rotation.y = Math.sin(t * 1.4 + n.phase) * 0.6;
      n.node.scaling.setAll(Math.sin(k * Math.PI) * 1.1);
    });
  }

  // ------------------------------------------------------------- tests

  debug(): { mode: string; busy: boolean; expect: number | string | null; q: number; song: number; items: { id: string; x: number; y: number }[] } {
    const items: { id: string; x: number; y: number }[] = [];
    const sp = (p: Vector3) => projectToScreen(this.scene, p);
    if (this.mode === 'menu') this.stationProxies.forEach((p) => items.push({ id: p.metadata.station, ...sp(p.getAbsolutePosition()) }));
    if (this.mode === 'drums') this.drums.forEach((d, i) => items.push({ id: `drum${i}`, ...sp(d.node.position.add(new Vector3(0, 1, 0))) }));
    if (this.mode === 'xylo') this.bars.forEach((b, i) => items.push({ id: `bar${i}`, ...sp(b.mesh.position) }));
    if (this.mode === 'dance') this.pads.forEach((p) => items.push({ id: `move_${p.move}`, ...sp(p.node.position.add(new Vector3(0, 0.6, 0))) }));
    let expect: number | string | null = null;
    if (this.mode === 'drums' && this.pattern.length) expect = this.pattern[this.step] ?? null;
    if (this.mode === 'xylo') expect = TWINKLE[this.songIdx] ?? null;
    if (this.mode === 'dance') expect = this.calls[this.q] ?? null;
    return { mode: this.mode, busy: this.busy, expect, q: this.q, song: this.songIdx, items };
  }
}
