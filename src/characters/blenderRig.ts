/**
 * Characters modelled in Blender (tools/blender/cast.py) and shipped as a
 * compact rig format: one JSON layout + one binary buffer per character.
 * Files are fetched once at boot (and cached by the service worker), then
 * rigs are built synchronously, with the same node layout as the procedural
 * rigs so the RigAnimator drives both. If anything is missing, callers fall
 * back to the procedural models.
 */
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Color3, Mesh, type Scene, TransformNode } from '../engine/babylon';
import type { MaterialLibrary } from '../engine/materials';
import type { Rig } from './models';

interface NodeDef {
  name: string;
  parent: string | null;
  pos: [number, number, number];
  mesh?: { vertexCount: number; indexCount: number; offset: number; index32: boolean };
}
interface ModelDef {
  id: string;
  triangles: number;
  /** Legacy: geometry in a separate .bin file. */
  bin?: string;
  /** Geometry as base64 (current format). */
  data?: string;
  nodes: NodeDef[];
}

export type ModelId = 'biscuit' | 'pepper' | 'poppy' | 'hoot' | 'bunbun' | 'dottie';
export const MODEL_IDS: ModelId[] = ['biscuit', 'pepper', 'poppy', 'hoot', 'bunbun', 'dottie'];

const loaded = new Map<string, { def: ModelDef; buf: ArrayBuffer }>();
let disabled = false;

/** Fetch every model (in parallel). Resolves even if some fail. */
export async function preloadModels(ids: ModelId[] = MODEL_IDS, base = './models/'): Promise<number> {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('models') === 'classic') {
    disabled = true;
    return 0;
  }
  await Promise.all(
    ids.map(async (id) => {
      if (loaded.has(id)) return;
      try {
        const def = (await (await fetch(`${base}${id}.json`)).json()) as ModelDef;
        let buf: ArrayBuffer;
        if (def.data) {
          // Geometry packed inside the JSON as base64: one file per character.
          buf = Uint8Array.from(atob(def.data), (c) => c.charCodeAt(0)).buffer;
        } else {
          const res = await fetch(`${base}${def.bin}`);
          if (!res.ok) throw new Error(String(res.status));
          buf = await res.arrayBuffer();
        }
        loaded.set(id, { def, buf });
      } catch {
        /* fall back to the procedural model */
      }
    }),
  );
  return loaded.size;
}

export function modelsReady(): string[] {
  return disabled ? [] : [...loaded.keys()];
}

const OUTLINE = new Color3(0.16, 0.13, 0.25);

/** Build a rig from a preloaded Blender model, or null if it is not available. */
export function buildModelRig(scene: Scene, mats: MaterialLibrary, id: ModelId, outline: boolean, visualScale = 1): Rig | null {
  const m = disabled ? undefined : loaded.get(id);
  if (!m) return null;
  const tag = `${id}_${Math.random().toString(36).slice(2, 6)}`;
  const root = new TransformNode(`${tag}_root`, scene);
  const nodes = new Map<string, TransformNode>();
  const meshes: Mesh[] = [];
  const material = mats.character();
  for (const n of m.def.nodes) {
    const t = new TransformNode(`${tag}_${n.name}`, scene);
    t.parent = n.parent ? nodes.get(n.parent) ?? root : root;
    t.position.set(n.pos[0], n.pos[1], n.pos[2]);
    nodes.set(n.name, t);
    if (!n.mesh) continue;
    const { vertexCount: vc, indexCount: ic, offset, index32 } = n.mesh;
    const positions = new Float32Array(m.buf, offset, vc * 3);
    const nb = new Int8Array(m.buf, offset + vc * 12, vc * 4);
    const cb = new Uint8Array(m.buf, offset + vc * 16, vc * 3);
    const iOff = offset + vc * 19;
    const indices = index32 ? new Uint32Array(m.buf.slice(iOff, iOff + ic * 4)) : new Uint16Array(m.buf.slice(iOff, iOff + ic * 2));
    const normals = new Float32Array(vc * 3);
    const colors = new Float32Array(vc * 4);
    for (let i = 0; i < vc; i++) {
      normals[i * 3] = nb[i * 4] / 127;
      normals[i * 3 + 1] = nb[i * 4 + 1] / 127;
      normals[i * 3 + 2] = nb[i * 4 + 2] / 127;
      colors[i * 4] = cb[i * 3] / 255;
      colors[i * 4 + 1] = cb[i * 3 + 1] / 255;
      colors[i * 4 + 2] = cb[i * 3 + 2] / 255;
      colors[i * 4 + 3] = 1;
    }
    // Welded vertices + recomputed normals give smooth, seam-free shading.
    VertexData.ComputeNormals(positions, indices, normals);
    const vd = new VertexData();
    vd.positions = positions;
    vd.normals = normals;
    vd.colors = colors;
    vd.indices = indices;
    const mesh = new Mesh(`${tag}_${n.name}_mesh`, scene);
    vd.applyToMesh(mesh, false);
    mesh.parent = t;
    mesh.material = material;
    mesh.isPickable = false;
    if (outline) {
      mesh.renderOutline = true;
      mesh.outlineColor = OUTLINE;
      mesh.outlineWidth = 0.009;
    }
    meshes.push(mesh);
  }
  const get = (k: string): TransformNode => {
    let t = nodes.get(k);
    if (!t) {
      // Rigs without ears (the duck) still need the nodes the animator moves.
      t = new TransformNode(`${tag}_${k}`, scene);
      t.parent = nodes.get('head') ?? root;
      nodes.set(k, t);
    }
    return t;
  };
  const visual = get('visual');
  visual.scaling.setAll(visualScale);
  return {
    root,
    visual,
    body: get('body'),
    head: get('head'),
    armL: get('armL'),
    armR: get('armR'),
    legL: get('legL'),
    legR: get('legR'),
    eyes: [get('eyeL'), get('eyeR')],
    earL: get('earL'),
    earR: get('earR'),
    tail: get('tail'),
    meshes,
    model: id,
  };
}
