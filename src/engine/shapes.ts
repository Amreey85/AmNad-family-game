/** Custom geometry that the stock builders do not provide. */
import { Mesh, Scene, VertexData } from './babylon';

/** A puffy faceted 5-point star, centred on the origin, facing -z. */
export function createStarMesh(name: string, scene: Scene, outer = 0.5, inner = 0.23, depth = 0.17): Mesh {
  const ring: Array<[number, number]> = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    ring.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return puffyPolygon(name, scene, ring, depth);
}

export type PuffyShape = 'circle' | 'square' | 'triangle' | 'star' | 'heart';

/** Outline (radius about 0.5) of a toddler shape, for sorters and cards. */
export function shapeRing(kind: PuffyShape): Array<[number, number]> {
  const ring: Array<[number, number]> = [];
  if (kind === 'star') {
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 0.24 : 0.52;
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      ring.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
  } else if (kind === 'circle') {
    for (let i = 0; i < 32; i++) ring.push([Math.cos((i / 32) * Math.PI * 2) * 0.48, Math.sin((i / 32) * Math.PI * 2) * 0.48]);
  } else if (kind === 'square') {
    for (const [x, y] of [[-0.42, -0.42], [0.42, -0.42], [0.42, 0.42], [-0.42, 0.42]]) ring.push([x, y]);
  } else if (kind === 'triangle') {
    for (let i = 0; i < 3; i++) ring.push([Math.cos(Math.PI / 2 + (i * 2 * Math.PI) / 3) * 0.55, Math.sin(Math.PI / 2 + (i * 2 * Math.PI) / 3) * 0.55 - 0.06]);
  } else {
    // Classic heart curve, scaled to about 1 unit across and centred.
    for (let i = 0; i < 40; i++) {
      const t = (i / 40) * Math.PI * 2;
      const x = 16 * Math.pow(Math.sin(t), 3);
      const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      ring.push([x * 0.03, y * 0.03 + 0.06]);
    }
  }
  return ring;
}

/** A puffy toy shape (circle, square, triangle, star or heart), facing -z. */
export function createShapeMesh(name: string, scene: Scene, kind: PuffyShape, depth = 0.16): Mesh {
  return puffyPolygon(name, scene, shapeRing(kind), depth);
}

/** Pillow-like solid from an outline that is star-shaped about the origin. */
export function puffyPolygon(name: string, scene: Scene, ring: Array<[number, number]>, depth = 0.17): Mesh {
  const n = ring.length;
  const positions: number[] = [];
  const indices: number[] = [];
  const normals: number[] = [];
  const pushTri = (a: number[], b: number[], c: number[]) => {
    // Face normal; flip winding so it points away from the star centre.
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const centroid = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    let tri = [a, b, c];
    if (n[0] * centroid[0] + n[1] * centroid[1] + n[2] * centroid[2] < 0) {
      tri = [a, c, b];
      n = n.map((x) => -x);
    }
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    const base = positions.length / 3;
    for (const p of tri) {
      positions.push(p[0], p[1], p[2]);
      normals.push(n[0] / len, n[1] / len, n[2] / len);
    }
    // Babylon is left-handed: reverse to match its front-face convention.
    indices.push(base, base + 2, base + 1);
  };
  for (const z of [-depth, depth]) {
    const c = [0, 0, z];
    for (let i = 0; i < n; i++) {
      const p = ring[i];
      const q = ring[(i + 1) % n];
      pushTri(c, [p[0], p[1], 0], [q[0], q[1], 0]);
    }
  }
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.uvs = new Array((positions.length / 3) * 2).fill(0);
  const mesh = new Mesh(name, scene);
  vd.applyToMesh(mesh);
  return mesh;
}
