/**
 * Prop kit for the explorer worlds: rounded, toy-like scenery built from
 * primitives, vertex-coloured and merged so whole worlds stay cheap to draw
 * on tablets.
 */
import {
  Color3,
  Color4,
  CreateBox,
  CreateCylinder,
  CreateDisc,
  CreatePlane,
  CreateSphere,
  CreateTorus,
  DynamicTexture,
  Mesh,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '../../engine/babylon';
import type { MaterialLibrary } from '../../engine/materials';
import { bakeGroundAO, mergeColored, type ColoredPart } from '../../engine/merge';

/** Collects coloured primitives, then merges them into one mesh. */
export class PropBatch {
  parts: ColoredPart[] = [];
  private n = 0;
  constructor(private scene: Scene) {}

  private add(mesh: Mesh, color: string, x: number, y: number, z: number): Mesh {
    mesh.position.set(x, y, z);
    this.parts.push({ mesh, color });
    return mesh;
  }

  ball(color: string, x: number, y: number, z: number, sx: number, sy = sx, sz = sx, seg = 14): Mesh {
    const m = CreateSphere(`kb${this.n++}`, { diameter: 1, segments: seg }, this.scene);
    m.scaling.set(sx, sy, sz);
    return this.add(m, color, x, y, z);
  }

  box(color: string, x: number, y: number, z: number, w: number, hgt: number, d: number): Mesh {
    const m = CreateBox(`kx${this.n++}`, { width: w, height: hgt, depth: d }, this.scene);
    return this.add(m, color, x, y, z);
  }

  cyl(color: string, x: number, y: number, z: number, top: number, bottom: number, hgt: number, tess = 16): Mesh {
    const m = CreateCylinder(`kc${this.n++}`, { diameterTop: top, diameterBottom: bottom, height: hgt, tessellation: tess }, this.scene);
    return this.add(m, color, x, y, z);
  }

  torus(color: string, x: number, y: number, z: number, d: number, t: number, tess = 20): Mesh {
    const m = CreateTorus(`kt${this.n++}`, { diameter: d, thickness: t, tessellation: tess }, this.scene);
    return this.add(m, color, x, y, z);
  }

  merge(name: string, mats: MaterialLibrary, opts: { ao?: boolean; parent?: TransformNode | null; emissive?: number } = {}): Mesh | null {
    const m = mergeColored(name, this.parts, mats, { parent: opts.parent ?? null, emissive: opts.emissive });
    this.parts = [];
    if (m && opts.ao !== false) bakeGroundAO(m, 1.4, 0.28);
    return m;
  }
}

const TREE_GREENS = ['#5CCB6B', '#4DB860', '#7AD86F', '#3FAE5A'];

export function tree(b: PropBatch, x: number, z: number, s = 1, variant = 0): void {
  b.cyl('#9A6A44', x, 0.7 * s, z, 0.22 * s, 0.34 * s, 1.4 * s, 10);
  const g = TREE_GREENS[variant % TREE_GREENS.length];
  const g2 = TREE_GREENS[(variant + 1) % TREE_GREENS.length];
  b.ball(g, x, 1.9 * s, z, 1.6 * s, 1.4 * s, 1.6 * s);
  b.ball(g2, x + 0.5 * s, 1.6 * s, z - 0.2 * s, 1.0 * s);
  b.ball(g2, x - 0.5 * s, 1.7 * s, z + 0.1 * s, 1.1 * s);
  b.ball(g, x, 2.5 * s, z + 0.1 * s, 0.9 * s);
  if (variant % 3 === 0) {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + variant;
      b.ball('#FF5D73', x + Math.cos(a) * 0.72 * s, 1.7 * s + (i % 2) * 0.5 * s, z + Math.sin(a) * 0.6 * s - 0.2 * s, 0.18 * s);
    }
  }
}

export function pine(b: PropBatch, x: number, z: number, s = 1): void {
  b.cyl('#8A5A3A', x, 0.4 * s, z, 0.2 * s, 0.26 * s, 0.8 * s, 8);
  b.cyl('#3FAE5A', x, 1.2 * s, z, 0, 1.6 * s, 1.4 * s, 10);
  b.cyl('#4DB860', x, 1.9 * s, z, 0, 1.2 * s, 1.1 * s, 10);
  b.cyl('#5CCB6B', x, 2.5 * s, z, 0, 0.8 * s, 0.9 * s, 10);
}

const FLOWER = ['#FF5D73', '#FFD23F', '#FF9CBC', '#9B5DE5', '#FFFFFF', '#4CC9F0'];

export function flower(b: PropBatch, x: number, z: number, i: number, s = 1): void {
  b.cyl('#3FAE5A', x, 0.16 * s, z, 0.04 * s, 0.05 * s, 0.32 * s, 6);
  const c = FLOWER[i % FLOWER.length];
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2;
    b.ball(c, x + Math.cos(a) * 0.09 * s, 0.34 * s, z + Math.sin(a) * 0.09 * s, 0.12 * s, 0.06 * s, 0.12 * s, 8);
  }
  b.ball('#FFD23F', x, 0.36 * s, z, 0.09 * s, 0.07 * s, 0.09 * s, 8);
}

export function bush(b: PropBatch, x: number, z: number, s = 1): void {
  b.ball('#4DB860', x, 0.35 * s, z, 1.1 * s, 0.8 * s, 0.9 * s, 12);
  b.ball('#5CCB6B', x + 0.4 * s, 0.3 * s, z - 0.1 * s, 0.7 * s, 0.6 * s, 0.7 * s, 12);
  b.ball('#5CCB6B', x - 0.4 * s, 0.28 * s, z + 0.1 * s, 0.7 * s, 0.55 * s, 0.7 * s, 12);
}

export function rock(b: PropBatch, x: number, z: number, s = 1): void {
  b.ball('#B8B2C8', x, 0.18 * s, z, 0.8 * s, 0.45 * s, 0.6 * s, 8);
  b.ball('#CFC9DC', x + 0.25 * s, 0.14 * s, z - 0.1 * s, 0.45 * s, 0.3 * s, 0.4 * s, 8);
}

export function mushroom(b: PropBatch, x: number, z: number, s = 1): void {
  b.cyl('#FFF3E0', x, 0.18 * s, z, 0.14 * s, 0.18 * s, 0.36 * s, 8);
  b.ball('#FF5D73', x, 0.38 * s, z, 0.5 * s, 0.3 * s, 0.5 * s, 10);
  b.ball('#FFFFFF', x + 0.12 * s, 0.48 * s, z - 0.1 * s, 0.09 * s);
  b.ball('#FFFFFF', x - 0.1 * s, 0.47 * s, z + 0.08 * s, 0.07 * s);
}

/** A puffy cloud as its own small mesh so it can drift. */
export function cloud(scene: Scene, mats: MaterialLibrary, name: string, s = 1): Mesh | null {
  const b = new PropBatch(scene);
  b.ball('#FFFFFF', 0, 0, 0, 2.4 * s, 1.4 * s, 1.5 * s, 12);
  b.ball('#FFFFFF', 1.2 * s, -0.2 * s, 0, 1.6 * s, 1.1 * s, 1.2 * s, 12);
  b.ball('#FFFFFF', -1.2 * s, -0.25 * s, 0.1 * s, 1.5 * s, 1 * s, 1.2 * s, 12);
  b.ball('#F1F6FF', 0.4 * s, -0.5 * s, 0.2 * s, 2.6 * s, 0.6 * s, 1.3 * s, 12);
  return b.merge(name, mats, { ao: false, emissive: 0.55 });
}

/** Ground disc with soft radial colour, plus a sandy rim and water ring. */
export function islandGround(scene: Scene, mats: MaterialLibrary, radius: number, opts: { grass?: string; grass2?: string; water?: boolean } = {}): Mesh {
  const size = 512;
  const tex = new DynamicTexture('islandTex', { width: size, height: size }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  const g = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size / 2);
  g.addColorStop(0, opts.grass ?? '#8EE07A');
  g.addColorStop(0.82, opts.grass2 ?? '#62C766');
  g.addColorStop(0.9, '#F6E3A8');
  g.addColorStop(1, '#EED08A');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // Grass tufts and tiny flower dots for texture.
  for (let i = 0; i < 1400; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * size * 0.43;
    const x = size / 2 + Math.cos(a) * r;
    const y = size / 2 + Math.sin(a) * r;
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.08)' : 'rgba(30,110,40,0.10)';
    ctx.beginPath();
    ctx.arc(x, y, 1.4 + (i % 3) * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  tex.update(true);
  const ground = CreateDisc('island', { radius, tessellation: 64 }, scene);
  ground.rotation.x = Math.PI / 2;
  const m = new StandardMaterial('islandMat', scene);
  m.diffuseTexture = tex;
  m.specularColor = new Color3(0.03, 0.03, 0.03);
  m.emissiveColor = new Color3(0.16, 0.16, 0.16);
  ground.material = m;
  ground.receiveShadows = true;
  ground.isPickable = false;
  // Cliff skirt so the island reads as a chunky toy.
  const b = new PropBatch(scene);
  b.cyl('#E8C27A', 0, -0.64, 0, radius * 2, radius * 1.86, 1.2, 64);
  b.cyl('#C98F5A', 0, -1.6, 0, radius * 1.86, radius * 1.2, 1.2, 64);
  b.merge('islandSkirt', mats, { ao: false });
  if (opts.water !== false) {
    const water = CreateDisc('water', { radius: radius * 4, tessellation: 64 }, scene);
    water.rotation.x = Math.PI / 2;
    water.position.y = -0.55;
    const wm = new StandardMaterial('waterMat', scene);
    const wt = new DynamicTexture('waterTex', { width: 256, height: 256 }, scene, true);
    const wc = wt.getContext() as unknown as CanvasRenderingContext2D;
    wc.fillStyle = '#5EC8F2';
    wc.fillRect(0, 0, 256, 256);
    wc.strokeStyle = 'rgba(255,255,255,0.35)';
    wc.lineWidth = 3;
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      wc.beginPath();
      wc.arc(x, y, 6 + Math.random() * 8, Math.PI * 1.1, Math.PI * 1.9);
      wc.stroke();
    }
    wt.update(true);
    wt.uScale = 10;
    wt.vScale = 10;
    wm.diffuseTexture = wt;
    wm.emissiveColor = new Color3(0.25, 0.3, 0.35);
    wm.specularColor = new Color3(0.4, 0.4, 0.4);
    water.material = wm;
    water.isPickable = false;
    scene.onBeforeRenderObservable.add(() => {
      wt.uOffset += 0.0004;
      wt.vOffset += 0.0002;
    });
  }
  return ground;
}

/** Square texture with a big rounded glyph, used for letter blocks and balloons. */
export function glyphTexture(scene: Scene, name: string, text: string, bg: string, fg = '#FFFFFF', size = 256): DynamicTexture {
  const tex = new DynamicTexture(name, { width: size, height: size }, scene, true);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  if (!bg) {
    ctx.clearRect(0, 0, size, size);
  } else {
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);
  // Soft inner bevel.
  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0, 'rgba(255,255,255,0.28)');
  g.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.14)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  ctx.lineWidth = size * 0.05;
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.strokeRect(size * 0.06, size * 0.06, size * 0.88, size * 0.88);
  }
  if (text) {
    ctx.font = `${Math.round(size * 0.66)}px "Titan One", "Baloo 2", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.07;
    ctx.strokeStyle = '#2A1E3B';
    ctx.strokeText(text, size / 2, size * 0.54);
    ctx.fillStyle = fg;
    ctx.fillText(text, size / 2, size * 0.54);
  }
  if (!bg) tex.hasAlpha = true;
  tex.update(true);
  return tex;
}

export function texturedMaterial(scene: Scene, name: string, tex: DynamicTexture, emissive = 0.35): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseTexture = tex;
  m.emissiveColor = new Color3(emissive, emissive, emissive);
  m.specularColor = new Color3(0.25, 0.25, 0.25);
  m.specularPower = 40;
  return m;
}

/** Billboard plane that always faces the camera. */
export function billboard(scene: Scene, name: string, w: number, hgt: number, tex: DynamicTexture): Mesh {
  const p = CreatePlane(name, { width: w, height: hgt }, scene);
  p.billboardMode = Mesh.BILLBOARDMODE_ALL;
  const m = new StandardMaterial(`${name}_m`, scene);
  m.diffuseTexture = tex;
  tex.hasAlpha = true;
  m.useAlphaFromDiffuseTexture = true;
  m.emissiveColor = new Color3(1, 1, 1);
  m.disableLighting = true;
  m.backFaceCulling = false;
  p.material = m;
  p.isPickable = false;
  return p;
}

/** An invisible, generous pick target (big touch area for small fingers). */
export function pickProxy(scene: Scene, name: string, diameter: number, parent: TransformNode, y = 0): Mesh {
  const s = CreateSphere(name, { diameter, segments: 6 }, scene);
  s.parent = parent;
  s.position.y = y;
  s.visibility = 0;
  s.isPickable = true;
  return s;
}

export const sky = (scene: Scene, top = '#7FCBFF'): void => {
  scene.clearColor = Color4.FromHexString(`${top}FF`);
};

export const v3 = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
