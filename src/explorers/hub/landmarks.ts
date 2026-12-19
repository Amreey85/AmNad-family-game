/**
 * One chunky, instantly recognisable 3D landmark per world, so a child who
 * cannot read can still find "the ABC blocks" or "the fire station".
 */
import { CreateBox, Mesh, Scene, TransformNode } from '../../engine/babylon';
import type { MaterialLibrary } from '../../engine/materials';
import { PropBatch, glyphTexture, texturedMaterial, tree, flower, pine, rock, bush } from '../worlds/kit';
import type { WorldId } from '../worlds/registry';

export interface Landmark {
  root: TransformNode;
  /** Parts that bounce or spin for life. */
  movers: { node: TransformNode; kind: 'bob' | 'spin' | 'sway'; phase: number; base: number }[];
}

function letterBlock(scene: Scene, parent: TransformNode, ch: string, colour: string, x: number, y: number, z: number, s: number, ry: number): Mesh {
  const tex = glyphTexture(scene, `lmk_${ch}`, ch, colour, '#FFFFFF', 128);
  const box = CreateBox(`lmkBlock_${ch}`, { size: s }, scene);
  box.material = texturedMaterial(scene, `lmkBlockMat_${ch}`, tex, 0.35);
  box.parent = parent;
  box.position.set(x, y, z);
  box.rotation.y = ry;
  box.isPickable = false;
  return box;
}

export function buildLandmark(scene: Scene, mats: MaterialLibrary, id: WorldId, colour: string): Landmark {
  const root = new TransformNode(`landmark_${id}`, scene);
  const movers: Landmark['movers'] = [];
  const b = new PropBatch(scene);
  // Round grassy plinth under every landmark.
  b.cyl('#7AD86F', 0, 0.12, 0, 5.2, 5.6, 0.3, 32);
  b.cyl(colour, 0, 0.02, 0, 5.7, 5.8, 0.12, 32);

  switch (id) {
    case 'abc': {
      letterBlock(scene, root, 'A', '#FF5D73', -0.9, 0.95, 0, 1.3, 0.25);
      letterBlock(scene, root, 'B', '#3A86FF', 0.6, 0.95, 0.2, 1.3, -0.3);
      const c = letterBlock(scene, root, 'C', '#FFD23F', -0.15, 2.25, 0.1, 1.3, 0.1);
      movers.push({ node: c, kind: 'sway', phase: 0, base: 2.25 });
      flower(b, 1.7, -1, 1, 1.4);
      flower(b, -1.9, -0.8, 3, 1.4);
      bush(b, 1.6, 1.2, 0.8);
      break;
    }
    case 'numbers': {
      // A little castle with number-coloured flags.
      b.box('#E9E1FF', 0, 1.1, 0, 2.6, 2, 2);
      for (const [x, z] of [[-1.3, -1], [1.3, -1], [-1.3, 1], [1.3, 1]]) {
        b.cyl('#D8CCFF', x, 1.5, z, 0.9, 0.9, 2.8, 16);
        b.cyl('#9B5DE5', x, 3.3, z, 0, 1.1, 1, 16);
      }
      b.box('#7B61FF', 0, 0.7, -1.02, 0.9, 1.2, 0.1);
      b.ball('#7B61FF', 0, 1.3, -1.02, 0.9, 0.9, 0.1);
      const flag = new TransformNode('numFlag', scene);
      flag.parent = root;
      flag.position.set(0, 2.1, 0);
      const fb = new PropBatch(scene);
      fb.cyl('#8A5A3A', 0, 0.8, 0, 0.08, 0.08, 1.6, 6);
      fb.box('#FFD23F', 0.4, 1.35, 0, 0.8, 0.5, 0.05);
      fb.merge('numFlagMesh', mats, { ao: false, parent: flag });
      movers.push({ node: flag, kind: 'sway', phase: 1, base: 2.1 });
      break;
    }
    case 'safari': {
      // Acacia tree, a striped tent and a waterhole.
      b.cyl('#9A6A44', -0.8, 1.2, 0.3, 0.26, 0.4, 2.4, 8);
      b.ball('#7CC36B', -0.8, 2.6, 0.3, 3, 0.8, 2.4, 12);
      b.ball('#8ED67A', -0.3, 2.9, 0.1, 1.8, 0.6, 1.6, 12);
      b.cyl('#FFB703', 1.2, 0.8, -0.4, 0, 1.9, 1.5, 6);
      b.cyl('#FFFFFF', 1.2, 0.6, -0.4, 0.6, 1.5, 0.3, 6);
      b.cyl('#5EC8F2', 0.4, 0.25, -1.6, 1.6, 1.6, 0.06, 20);
      rock(b, -1.9, -1.3, 0.8);
      // A friendly giraffe-shaped silhouette made of rounded parts.
      const g = new TransformNode('giraffe', scene);
      g.parent = root;
      g.position.set(1.4, 0, 1.2);
      const gb = new PropBatch(scene);
      gb.ball('#FFC94D', 0, 1.1, 0, 0.9, 0.7, 1.3);
      for (const [x, z] of [[-0.25, -0.4], [0.25, -0.4], [-0.25, 0.4], [0.25, 0.4]]) gb.cyl('#FFC94D', x, 0.45, z, 0.14, 0.14, 0.9, 8);
      const neck = gb.cyl('#FFC94D', 0, 1.9, -0.55, 0.2, 0.28, 1.5, 10);
      neck.rotation.x = -0.35;
      gb.ball('#FFC94D', 0, 2.65, -0.85, 0.5, 0.45, 0.65);
      gb.ball('#2A1E3B', -0.14, 2.75, -1.1, 0.08);
      gb.ball('#2A1E3B', 0.14, 2.75, -1.1, 0.08);
      for (const [x, y, z] of [[0.2, 1.3, -0.3], [-0.25, 1.1, 0.2], [0.1, 1.2, 0.45], [0, 1.9, -0.65]]) gb.ball('#C77B2E', x, y, z, 0.25, 0.22, 0.05);
      gb.merge('giraffeMesh', mats, { parent: g });
      movers.push({ node: g, kind: 'bob', phase: 2, base: 0 });
      break;
    }
    case 'rescue': {
      // Fire-and-rescue station with a spinning beacon.
      b.box('#F4F1FF', 0, 1.1, 0, 3, 2.2, 2);
      b.box('#3A86FF', 0, 2.35, 0, 3.2, 0.35, 2.2);
      b.box('#FF5D73', 0, 0.75, -1.02, 1.6, 1.5, 0.1);
      for (let i = 0; i < 4; i++) b.box('#FFFFFF', 0, 0.3 + i * 0.35, -1.08, 1.5, 0.05, 0.05);
      b.box('#2A1E3B', -1.1, 1.6, -1.02, 0.6, 0.6, 0.06);
      b.box('#2A1E3B', 1.1, 1.6, -1.02, 0.6, 0.6, 0.06);
      const beacon = new TransformNode('beacon', scene);
      beacon.parent = root;
      beacon.position.set(0, 2.8, 0);
      const bb = new PropBatch(scene);
      bb.cyl('#FF3355', 0, 0.2, 0, 0.5, 0.6, 0.45, 12);
      bb.box('#FFF3A8', 0, 0.2, -0.28, 0.2, 0.25, 0.08);
      bb.merge('beaconMesh', mats, { ao: false, emissive: 0.6, parent: beacon });
      movers.push({ node: beacon, kind: 'spin', phase: 0, base: 2.8 });
      tree(b, 1.9, 1.2, 0.6, 1);
      break;
    }
    case 'ocean': {
      // Lighthouse, a little boat and a splashing whale tail.
      b.cyl('#FFFFFF', -0.6, 1.6, 0.4, 0.9, 1.3, 3.2, 16);
      b.cyl('#FF5D73', -0.6, 1.0, 0.4, 1.18, 1.22, 0.45, 16);
      b.cyl('#FF5D73', -0.6, 2.4, 0.4, 0.98, 1.04, 0.45, 16);
      b.cyl('#FFF3A8', -0.6, 3.4, 0.4, 0.8, 0.8, 0.5, 12);
      b.cyl('#3A86FF', -0.6, 3.9, 0.4, 0, 1, 0.6, 12);
      b.cyl('#5EC8F2', 1, 0.22, -0.6, 2.6, 2.6, 0.06, 24);
      const boat = new TransformNode('boat', scene);
      boat.parent = root;
      boat.position.set(1, 0.3, -0.6);
      const ob = new PropBatch(scene);
      ob.box('#FF9F1C', 0, 0.15, 0, 1.2, 0.35, 0.55);
      ob.cyl('#8A5A3A', 0, 0.8, 0, 0.06, 0.06, 1.1, 6);
      const sail = ob.cyl('#FFFFFF', 0.2, 0.85, 0, 0, 0.8, 0.9, 3);
      sail.rotation.y = Math.PI / 6;
      ob.merge('boatMesh', mats, { ao: false, parent: boat });
      movers.push({ node: boat, kind: 'bob', phase: 0.5, base: 0.3 });
      rock(b, 1.9, 1.2, 0.7);
      break;
    }
    case 'town': {
      const houses: [number, number, string, string][] = [[-1, 0.2, '#FFE8CC', '#FF7A59'], [1, -0.4, '#E0F4FF', '#3A86FF'], [0.3, 1.3, '#FFF6D6', '#2EC27E']];
      for (const [x, z, wall, roof] of houses) {
        b.box(wall, x, 0.75, z, 1.3, 1.3, 1.2);
        const r = b.cyl(roof, x, 1.75, z, 0, 1.9, 0.9, 4);
        r.rotation.y = Math.PI / 4;
        b.box('#8A5A3A', x, 0.45, z - 0.61, 0.35, 0.6, 0.04);
        b.box('#7FD1FF', x + 0.35, 0.95, z - 0.61, 0.3, 0.3, 0.04);
      }
      // A zebra crossing for road-safety stories.
      for (let i = 0; i < 4; i++) b.box('#FFFFFF', -0.6 + i * 0.42, 0.29, -1.6, 0.26, 0.02, 0.9);
      b.box('#6B6680', 0, 0.27, -1.6, 2.4, 0.02, 1);
      pine(b, 1.9, 1.3, 0.55);
      break;
    }
    case 'art': {
      // Easel with a rainbow canvas and a giant paint palette.
      b.cyl('#9A6A44', -0.4, 1.2, 0.3, 0.1, 0.1, 2.4, 6).rotation.z = 0.12;
      b.cyl('#9A6A44', 0.4, 1.2, 0.3, 0.1, 0.1, 2.4, 6).rotation.z = -0.12;
      b.box('#FFFFFF', 0, 1.6, 0.15, 1.7, 1.3, 0.08);
      ['#FF5D73', '#FF9F1C', '#FFD23F', '#2EC27E', '#3A86FF', '#9B5DE5'].forEach((c, i) => b.box(c, 0, 2.05 - i * 0.17, 0.1, 1.5, 0.15, 0.04));
      const pal = new TransformNode('palette', scene);
      pal.parent = root;
      pal.position.set(1.3, 0.6, -0.9);
      const pb = new PropBatch(scene);
      pb.cyl('#F5D9A8', 0, 0, 0, 1.8, 1.8, 0.12, 24);
      ['#FF5D73', '#FFD23F', '#2EC27E', '#3A86FF', '#9B5DE5'].forEach((c, i) => {
        const a = i * 1.1;
        pb.ball(c, Math.cos(a) * 0.55, 0.08, Math.sin(a) * 0.55, 0.32, 0.12, 0.32);
      });
      pb.merge('paletteMesh', mats, { ao: false, parent: pal });
      pal.rotation.x = -0.5;
      movers.push({ node: pal, kind: 'bob', phase: 1.3, base: 0.6 });
      flower(b, -1.8, -0.9, 2, 1.3);
      break;
    }
    case 'music': {
      // A round stage, a big drum and floating notes.
      b.cyl('#FFE066', 0, 0.35, 0.3, 3.6, 3.8, 0.4, 32);
      b.cyl('#FF5D73', -0.6, 0.95, 0.4, 1.2, 1.2, 0.9, 20);
      b.cyl('#FFFFFF', -0.6, 1.42, 0.4, 1.15, 1.15, 0.06, 20);
      b.cyl('#3A86FF', 0.8, 0.9, 0.6, 0.5, 0.5, 0.8, 14);
      for (let i = 0; i < 2; i++) {
        const note = new TransformNode(`note${i}`, scene);
        note.parent = root;
        note.position.set(-0.6 + i * 1.5, 2.6 + i * 0.4, -0.2);
        const nb = new PropBatch(scene);
        nb.ball('#2A1E3B', 0, 0, 0, 0.5, 0.4, 0.3);
        nb.box('#2A1E3B', 0.22, 0.6, 0, 0.08, 1.2, 0.08);
        nb.box('#2A1E3B', 0.42, 1.15, 0, 0.4, 0.12, 0.08);
        nb.merge(`noteMesh${i}`, mats, { ao: false, parent: note });
        movers.push({ node: note, kind: 'bob', phase: i * 1.6, base: note.position.y });
      }
      break;
    }
  }
  b.merge(`landmarkMesh_${id}`, mats, { parent: root });
  return { root, movers };
}

/** A few trees, rocks and flowers scattered between landmarks. */
export function scatterDecor(scene: Scene, mats: MaterialLibrary, radius: number, avoid: { x: number; z: number; r: number }[]): void {
  const b = new PropBatch(scene);
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const clear = (x: number, z: number, r: number) => avoid.every((a) => Math.hypot(a.x - x, a.z - z) > a.r + r);
  for (let i = 0; i < 70; i++) {
    const a = rnd() * Math.PI * 2;
    const d = 4 + rnd() * (radius - 5);
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const kind = rnd();
    if (kind < 0.3 && clear(x, z, 1.5)) tree(b, x, z, 0.7 + rnd() * 0.4, i);
    else if (kind < 0.42 && clear(x, z, 1.2)) pine(b, x, z, 0.6 + rnd() * 0.3);
    else if (kind < 0.55 && clear(x, z, 0.8)) bush(b, x, z, 0.6 + rnd() * 0.3);
    else if (kind < 0.62 && clear(x, z, 0.6)) rock(b, x, z, 0.6 + rnd() * 0.4);
    else if (clear(x, z, 0.3)) flower(b, x, z, i, 1.2);
  }
  b.merge('hubDecor', mats);
}
