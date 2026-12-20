/**
 * Original toy-style 3D creatures for Number Kingdom and Animal Safari:
 * Momo the little dragon, Tumbo the elephant and the safari friends.
 * Every creature uses the shared rig shape (body, head, arms, legs, ears,
 * tail, blinking eyes), so the same procedural animator gives them idle
 * breathing, blinking, walking, hopping, waving and celebrating.
 */
import type { MaterialLibrary } from '../../engine/materials';
import type { Scene, TransformNode } from '../../engine/babylon';
import { Builder, buildFace, OUTLINE, type Rig } from '../../characters/models';

export type CreatureKind = 'dragon' | 'lion' | 'elephant' | 'giraffe' | 'zebra' | 'monkey' | 'hippo' | 'parrot' | 'frog' | 'turtle' | 'crab' | 'octopus';

interface Palette {
  fur: string;
  dark: string;
  belly: string;
  accent: string;
  feet?: string;
}

const PAL: Record<CreatureKind, Palette> = {
  dragon: { fur: '#6EDCB0', dark: '#3FBF8F', belly: '#FFF1B8', accent: '#FF8FB8' },
  lion: { fur: '#FFC15E', dark: '#E8973A', belly: '#FFE9C2', accent: '#C9672B' },
  elephant: { fur: '#A9B7D6', dark: '#8797BD', belly: '#D9E1F2', accent: '#FF8FB8' },
  giraffe: { fur: '#FFD46B', dark: '#C98A3B', belly: '#FFF0C2', accent: '#8A5A2B' },
  zebra: { fur: '#FFFFFF', dark: '#2A2238', belly: '#F2EEF8', accent: '#2A2238' },
  monkey: { fur: '#A86E45', dark: '#7E4E2E', belly: '#F2C9A0', accent: '#F2C9A0' },
  hippo: { fur: '#B79AD8', dark: '#9479BD', belly: '#E6D8F5', accent: '#FF9CBC' },
  parrot: { fur: '#FF4D5E', dark: '#D93245', belly: '#FFD23F', accent: '#3A86FF', feet: '#9A9AA8' },
  frog: { fur: '#7AD65B', dark: '#4DB33A', belly: '#E8F7B0', accent: '#FF7EB6' },
  turtle: { fur: '#8EDB8A', dark: '#2E9E6A', belly: '#F4EFC2', accent: '#7FE0C0' },
  crab: { fur: '#FF6F5E', dark: '#E0483A', belly: '#FFD3C4', accent: '#FFE1D9' },
  octopus: { fur: '#C08BFF', dark: '#9A5FE0', belly: '#EBD9FF', accent: '#FF9EBB' },
};

/** Chibi style: head about 1.3x larger than life, eyes a little bigger still. */
const CHIBI_HEAD = 1.3;
const CHIBI_EYES = 1.15;
const chibiFace = (b: Builder, head: TransformNode, o: Parameters<typeof buildFace>[2]): TransformNode[] => buildFace(b, head, { ...o, scale: (o.scale ?? 1) * CHIBI_EYES });

/** Build a creature rig. `scale` 1 is about the height of the hero buddies. */
export function buildCreature(scene: Scene, mats: MaterialLibrary, kind: CreatureKind, outline: boolean, scale = 1): Rig {
  const pal = PAL[kind];
  const b = new Builder(scene, mats, `cr_${kind}_${Math.random().toString(36).slice(2, 6)}`);
  const root = b.node('root', null);
  const visual = b.node('visual', root);
  visual.scaling.setAll(scale);
  const tall = kind === 'giraffe' ? 0.5 : 0;
  const body = b.node('body', visual, 0, 0.36, 0);
  const chunky = kind === 'hippo' || kind === 'elephant' ? 1.18 : kind === 'crab' ? 1.3 : kind === 'turtle' ? 1.1 : 1;

  // Legs with round feet.
  const legs: TransformNode[] = [];
  for (const side of [-1, 1]) {
    const leg = b.node('leg', body, side * 0.15 * chunky, 0, 0);
    const foot = pal.feet ?? (kind === 'zebra' ? '#2A2238' : kind === 'giraffe' ? pal.accent : pal.dark);
    b.capsule(leg, kind === 'parrot' ? pal.feet! : pal.fur, 0, -0.14, 0, 0.09 * chunky, 0.3);
    b.ball(leg, foot, 0, -0.29, -0.05, 0.22 * chunky, 0.11, 0.28);
    if (kind === 'elephant' || kind === 'hippo') for (const t of [-1, 0, 1]) b.ball(leg, '#FFFFFF', t * 0.06, -0.29, -0.18, 0.05, 0.04, 0.03);
    legs.push(leg);
  }

  // Round body with a soft belly.
  b.ball(body, pal.fur, 0, 0.28, 0, 0.7 * chunky, 0.7, 0.62 * chunky);
  b.ball(body, pal.belly, 0, 0.26, -0.21 * chunky, 0.46 * chunky, 0.48, 0.24);
  if (kind === 'zebra') for (let i = 0; i < 4; i++) b.torus(body, pal.dark, 0, 0.08 + i * 0.13, 0, 0.62 - Math.abs(i - 1.5) * 0.08, 0.05).rotation.z = 0.25 * (i % 2 ? 1 : -1);
  if (kind === 'giraffe') {
    for (let i = 0; i < 7; i++) {
      const a = i * 2.1;
      b.ball(body, pal.dark, Math.cos(a) * 0.31, 0.2 + (i % 3) * 0.12, Math.sin(a) * 0.27 + 0.02, 0.14, 0.12, 0.06).rotation.y = -a;
    }
  }
  if (kind === 'dragon') {
    // Little back wings and a spiky ridge.
    for (const side of [-1, 1]) {
      const w = b.ball(body, pal.accent, side * 0.26, 0.5, 0.26, 0.1, 0.34, 0.3);
      w.rotation.z = side * -0.7;
      w.rotation.y = side * 0.5;
    }
    for (let i = 0; i < 3; i++) b.cyl(body, pal.accent, 0, 0.62 - i * 0.18, 0.3 + i * 0.02, 0, 0.14, 0.16, 6).rotation.x = -0.9;
  }
  if (kind === 'parrot') for (const side of [-1, 1]) b.ball(body, pal.accent, side * 0.3, 0.25, 0.08, 0.14, 0.42, 0.3).rotation.z = side * 0.25;
  if (kind === 'turtle') {
    // A domed shell with soft hexagon patches.
    b.ball(body, pal.dark, 0, 0.36, 0.12, 0.84, 0.7, 0.72);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.ball(body, pal.accent, Math.cos(a) * 0.26, 0.42 + Math.sin(a) * 0.16, 0.44, 0.2, 0.16, 0.08);
    }
    b.ball(body, pal.accent, 0, 0.58, 0.36, 0.24, 0.2, 0.1);
    b.torus(body, '#F4EFC2', 0, 0.18, 0.06, 0.8, 0.06).rotation.x = 0.15;
  }
  if (kind === 'octopus') {
    // Six curly tentacles around the base (the two legs make eight).
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.5;
      const t = b.capsule(body, pal.fur, Math.cos(a) * 0.3, -0.02, Math.sin(a) * 0.26, 0.07, 0.34);
      t.rotation.z = Math.cos(a) * 0.9;
      t.rotation.x = -Math.sin(a) * 0.9;
      b.ball(body, pal.accent, Math.cos(a) * 0.44, -0.14, Math.sin(a) * 0.38, 0.1);
    }
  }

  // Arms (wings for the parrot).
  const arms: TransformNode[] = [];
  for (const side of [-1, 1]) {
    const arm = b.node('arm', body, side * 0.32 * chunky, 0.4, 0);
    if (kind === 'parrot') {
      b.ball(arm, '#2EC27E', side * 0.04, -0.12, 0.02, 0.14, 0.38, 0.26).rotation.z = side * 0.3;
    } else if (kind === 'crab') {
      // Big friendly claws.
      b.capsule(arm, pal.fur, side * 0.06, -0.08, 0, 0.06, 0.24);
      b.ball(arm, pal.fur, side * 0.12, -0.26, -0.06, 0.26, 0.3, 0.2);
      b.ball(arm, pal.dark, side * 0.2, -0.38, -0.1, 0.12, 0.16, 0.12).rotation.z = side * 0.5;
    } else if (kind === 'turtle') {
      b.ball(arm, pal.fur, side * 0.08, -0.16, 0, 0.18, 0.38, 0.12).rotation.z = side * 0.5;
    } else {
      b.capsule(arm, pal.fur, side * 0.02, -0.12, 0, 0.075 * chunky, 0.3);
      b.ball(arm, kind === 'monkey' ? pal.belly : pal.fur, side * 0.03, -0.27, 0, 0.13 * chunky);
    }
    arm.rotation.z = side * 0.2;
    arms.push(arm);
  }

  // Tail.
  const tail = b.node('tail', body, 0, 0.12, 0.28);
  if (kind === 'lion') {
    b.capsule(tail, pal.fur, 0, 0.16, 0.08, 0.04, 0.4).rotation.x = -0.6;
    b.ball(tail, pal.accent, 0, 0.34, 0.2, 0.16);
  } else if (kind === 'monkey') {
    b.torus(tail, pal.dark, 0, 0.28, 0.16, 0.34, 0.06).rotation.y = Math.PI / 2;
  } else if (kind === 'dragon') {
    b.capsule(tail, pal.fur, 0, 0.06, 0.16, 0.1, 0.46).rotation.x = -1.2;
    b.cyl(tail, pal.accent, 0, 0.14, 0.4, 0, 0.16, 0.18, 4).rotation.x = -1.2;
  } else if (kind === 'parrot') {
    for (const [c, x] of [['#3A86FF', -0.07], ['#FFD23F', 0], ['#2EC27E', 0.07]] as const) b.ball(tail, c, x, -0.06, 0.2, 0.09, 0.08, 0.36).rotation.x = 0.7;
  } else if (kind === 'turtle') {
    b.cyl(tail, pal.fur, 0, 0.02, 0.18, 0, 0.12, 0.2, 8).rotation.x = -1.3;
  } else if (kind === 'zebra' || kind === 'giraffe' || kind === 'elephant' || kind === 'hippo') {
    b.capsule(tail, pal.fur, 0, 0.06, 0.08, 0.03, 0.3).rotation.x = -0.4;
    b.ball(tail, kind === 'zebra' ? pal.dark : pal.accent, 0, -0.08, 0.14, 0.08);
  }

  // Head (the giraffe's sits on a long neck).
  if (tall) {
    for (let i = 0; i < 3; i++) b.ball(body, pal.fur, 0, 0.66 + i * 0.18, 0, 0.26, 0.24, 0.26);
    for (let i = 0; i < 3; i++) b.ball(body, pal.dark, 0.1, 0.7 + i * 0.18, -0.06, 0.08, 0.09, 0.04);
  }
  const head = b.node('head', body, 0, 0.58 + tall, 0);
  const headW = kind === 'hippo' ? 0.86 : kind === 'frog' ? 0.92 : 0.8;
  b.ball(head, pal.fur, 0, 0.3, 0, headW, kind === 'frog' ? 0.62 : 0.74, 0.76, 22);
  let eyes: TransformNode[];
  switch (kind) {
    case 'lion': {
      // Fluffy mane: a ring of soft puffs around the face.
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        b.ball(head, i % 2 ? pal.accent : pal.dark, Math.cos(a) * 0.43, 0.3 + Math.sin(a) * 0.42, 0.08, 0.3, 0.3, 0.26);
      }
      b.ball(head, pal.belly, 0, 0.18, -0.3, 0.42, 0.28, 0.26);
      b.ball(head, '#8A4B2A', 0, 0.26, -0.43, 0.14, 0.09, 0.08);
      eyes = chibiFace(b, head, { eyeY: 0.4, eyeX: 0.15, front: 0.32 });
      break;
    }
    case 'elephant': {
      // Curly trunk built from shrinking segments.
      for (let i = 0; i < 5; i++) b.ball(head, pal.fur, 0, 0.18 - i * 0.09, -0.4 - i * 0.05 + (i > 3 ? 0.06 : 0), 0.22 - i * 0.025);
      b.ball(head, pal.dark, 0, -0.22, -0.56, 0.12, 0.06, 0.1);
      eyes = chibiFace(b, head, { eyeY: 0.42, eyeX: 0.17, front: 0.31 });
      b.ball(head, pal.accent, 0, 0.68, 0.06, 0.3, 0.08, 0.3); // a tiny party hat brim
      b.cyl(head, '#FFD23F', 0, 0.82, 0.06, 0, 0.22, 0.26, 12);
      break;
    }
    case 'giraffe': {
      b.ball(head, pal.belly, 0, 0.16, -0.3, 0.44, 0.3, 0.3);
      for (const side of [-1, 1]) b.ball(head, '#5A3A1E', side * 0.08, 0.2, -0.44, 0.05);
      eyes = chibiFace(b, head, { eyeY: 0.42, eyeX: 0.15, front: 0.3 });
      for (const side of [-1, 1]) {
        b.cyl(head, pal.accent, side * 0.12, 0.72, 0, 0.06, 0.08, 0.22, 8);
        b.ball(head, pal.accent, side * 0.12, 0.85, 0, 0.11);
      }
      break;
    }
    case 'zebra': {
      b.ball(head, '#3B3150', 0, 0.16, -0.32, 0.4, 0.28, 0.28);
      for (let i = 0; i < 3; i++) b.torus(head, pal.dark, 0, 0.42 + i * 0.1, 0, 0.7 - i * 0.12, 0.04);
      eyes = chibiFace(b, head, { eyeY: 0.42, eyeX: 0.16, front: 0.31 });
      for (let i = 0; i < 4; i++) b.ball(head, pal.dark, 0, 0.6 + i * 0.03, 0.12 + i * 0.1, 0.1, 0.18, 0.1);
      break;
    }
    case 'monkey': {
      b.ball(head, pal.belly, 0, 0.26, -0.26, 0.6, 0.52, 0.3);
      b.ball(head, pal.belly, 0, 0.14, -0.36, 0.34, 0.2, 0.2);
      eyes = chibiFace(b, head, { eyeY: 0.36, eyeX: 0.13, front: 0.38 });
      break;
    }
    case 'hippo': {
      b.ball(head, pal.belly, 0, 0.12, -0.3, 0.7, 0.38, 0.4);
      for (const side of [-1, 1]) b.ball(head, pal.dark, side * 0.12, 0.2, -0.5, 0.07, 0.05, 0.03);
      eyes = chibiFace(b, head, { eyeY: 0.48, eyeX: 0.18, front: 0.26 });
      break;
    }
    case 'parrot': {
      b.ball(head, '#FFFFFF', 0, 0.3, -0.24, 0.52, 0.36, 0.26);
      b.ball(head, '#FFD23F', 0, 0.16, -0.4, 0.2, 0.22, 0.26).rotation.x = 0.4;
      b.ball(head, '#2A1E3B', 0, 0.08, -0.38, 0.1, 0.1, 0.12);
      eyes = chibiFace(b, head, { eyeY: 0.38, eyeX: 0.15, front: 0.33 });
      for (let i = 0; i < 3; i++) b.ball(head, i === 1 ? '#FFD23F' : pal.fur, (i - 1) * 0.08, 0.7 + (i === 1 ? 0.06 : 0), 0.06, 0.1, 0.24, 0.1).rotation.z = (i - 1) * -0.4;
      break;
    }
    case 'frog': {
      // Big eyes sit on top of the head like little domes.
      for (const side of [-1, 1]) b.ball(head, pal.fur, side * 0.22, 0.58, -0.08, 0.36);
      eyes = chibiFace(b, head, { eyeY: 0.6, eyeX: 0.22, front: 0.24, scale: 1.25 });
      b.torus(head, '#2A1E3B', 0, 0.18, -0.32, 0.34, 0.03).rotation.x = 1.3;
      for (const side of [-1, 1]) b.ball(head, pal.accent, side * 0.3, 0.24, -0.24, 0.12, 0.07, 0.05);
      break;
    }
    case 'turtle': {
      b.ball(head, pal.belly, 0, 0.18, -0.3, 0.46, 0.28, 0.26);
      b.torus(head, '#2A1E3B', 0, 0.16, -0.38, 0.18, 0.022).rotation.x = 1.25;
      eyes = chibiFace(b, head, { eyeY: 0.42, eyeX: 0.16, front: 0.31, scale: 1.1 });
      // A little sun hat with a flower.
      b.cyl(head, '#FFE7A3', 0, 0.68, 0.04, 0.9, 0.9, 0.04, 22);
      b.ball(head, '#FFE7A3', 0, 0.74, 0.04, 0.46, 0.24, 0.46);
      b.torus(head, '#FF7EB6', 0, 0.72, 0.04, 0.48, 0.05);
      b.ball(head, '#FFFFFF', 0.24, 0.78, -0.08, 0.12);
      b.ball(head, '#FFD23F', 0.24, 0.78, -0.14, 0.06);
      break;
    }
    case 'crab': {
      // Eyes on little stalks, a wide smile.
      for (const side of [-1, 1]) b.cyl(head, pal.fur, side * 0.17, 0.62, -0.06, 0.08, 0.1, 0.24, 8);
      eyes = chibiFace(b, head, { eyeY: 0.5, eyeX: 0.17, front: 0.3, scale: 1.15 });
      b.torus(head, '#2A1E3B', 0, 0.2, -0.33, 0.26, 0.025).rotation.x = 1.25;
      for (let i = 0; i < 3; i++) b.ball(head, pal.accent, -0.2 + i * 0.2, 0.62, 0.22, 0.12, 0.08, 0.08);
      break;
    }
    case 'octopus': {
      for (let i = 0; i < 5; i++) {
        const a = i * 1.3;
        b.ball(head, pal.dark, Math.cos(a) * 0.3, 0.52 + Math.sin(a) * 0.12, 0.2, 0.12, 0.1, 0.06);
      }
      eyes = chibiFace(b, head, { eyeY: 0.38, eyeX: 0.16, front: 0.33, scale: 1.2 });
      b.torus(head, '#2A1E3B', 0, 0.16, -0.34, 0.1, 0.025).rotation.x = 1.4;
      b.ball(head, '#FFD23F', -0.2, 0.7, -0.08, 0.16, 0.12, 0.12); // a bow
      b.ball(head, '#FFD23F', -0.04, 0.7, -0.1, 0.16, 0.12, 0.12);
      break;
    }
    case 'dragon':
    default: {
      b.ball(head, pal.belly, 0, 0.18, -0.3, 0.46, 0.3, 0.28);
      for (const side of [-1, 1]) b.ball(head, pal.dark, side * 0.08, 0.24, -0.44, 0.05);
      eyes = chibiFace(b, head, { eyeY: 0.42, eyeX: 0.16, front: 0.31, scale: 1.1 });
      for (const side of [-1, 1]) {
        b.ball(head, pal.accent, side * 0.26, 0.2, -0.26, 0.12, 0.07, 0.05);
        const horn = b.cyl(head, '#FFF6D8', side * 0.16, 0.74, 0.04, 0, 0.12, 0.24, 10);
        horn.rotation.z = -side * 0.25;
      }
      break;
    }
  }
  // Chibi blush on every cheek (the frog already has rosy ones).
  if (kind !== 'frog') {
    const cheek = kind === 'parrot' || kind === 'monkey' ? -0.36 : -0.29;
    for (const side of [-1, 1]) b.ball(head, '#FF9EBB', side * 0.27, 0.24, cheek, 0.12, 0.065, 0.04);
  }
  // Chibi proportions: a big round head on a small body.
  head.scaling.setAll(CHIBI_HEAD);
  head.position.y -= 0.04;

  // Ears.
  const ears: TransformNode[] = [];
  for (const side of [-1, 1]) {
    const ear = b.node('ear', head, side * 0.3, 0.5, 0.02);
    if (kind === 'elephant') {
      ear.position.set(side * 0.42, 0.36, 0.06);
      b.ball(ear, pal.fur, side * 0.12, 0, 0, 0.12, 0.56, 0.5);
      b.ball(ear, pal.accent, side * 0.1, 0, -0.03, 0.06, 0.4, 0.36);
    } else if (kind === 'monkey') {
      ear.position.set(side * 0.42, 0.32, 0);
      b.ball(ear, pal.fur, 0, 0, 0, 0.12, 0.26, 0.24);
      b.ball(ear, pal.belly, 0, 0, -0.02, 0.06, 0.16, 0.14);
    } else if (kind === 'lion' || kind === 'hippo') {
      b.ball(ear, pal.fur, 0, 0.1, 0, 0.18, 0.16, 0.1);
      b.ball(ear, pal.accent, 0, 0.1, -0.03, 0.1, 0.09, 0.06);
    } else if (kind === 'zebra' || kind === 'giraffe') {
      const cone = b.cyl(ear, pal.fur, side * 0.06, 0.06, 0, 0, 0.16, 0.3, 8);
      cone.rotation.z = -side * 0.9;
    } else if (kind === 'dragon') {
      b.cyl(ear, pal.dark, side * 0.04, 0.02, 0.04, 0, 0.16, 0.22, 6).rotation.z = -side * 1.1;
    }
    ears.push(ear);
  }

  b.bake();
  if (outline) {
    for (const m of b.meshes) {
      m.renderOutline = true;
      m.outlineColor = OUTLINE;
      m.outlineWidth = 0.009;
    }
  }
  return { root, visual, body, head, armL: arms[0], armR: arms[1], legL: legs[0], legR: legs[1], eyes, earL: ears[0], earR: ears[1], tail, meshes: b.meshes };
}
