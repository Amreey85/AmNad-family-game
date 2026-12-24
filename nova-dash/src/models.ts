import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { PickupKind } from "./sim.ts";

// Everything in the game is built here from simple shapes: glossy vinyl-toy materials, chunky proportions.

export const INK = "#10163a";
export const CORAL = "#ff3d5a";
export const SUN = "#ffc93d";

export const vinyl = (color: string, o: Partial<THREE.MeshPhysicalMaterialParameters> = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.34, clearcoat: 0.85, clearcoatRoughness: 0.18, ...o });
export const glow = (color: string, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, toneMapped: false });

type V3 = [number, number, number];
export function put(geo: THREE.BufferGeometry, mat: THREE.Material, p: V3 = [0, 0, 0], r: V3 = [0, 0, 0], s: number | V3 = 1) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...p);
  m.rotation.set(...r);
  if (typeof s === "number") m.scale.setScalar(s);
  else m.scale.set(...s);
  m.castShadow = true;
  return m;
}
const ball = new THREE.SphereGeometry(1, 28, 20);
const box = (w: number, h: number, d: number, r = 0.08) => new RoundedBoxGeometry(w, h, d, 4, r);

/** One mesh out of many coloured parts, so a whole forest costs a single draw. */
export function paint(parts: [THREE.BufferGeometry, string, V3?, V3?, (number | V3)?][]) {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  const geos = parts.map(([g, color, p = [0, 0, 0], r = [0, 0, 0], s = 1]) => {
    const x = (g.index ? g.toNonIndexed() : g.clone()) as THREE.BufferGeometry;
    for (const k of Object.keys(x.attributes)) if (k !== "position" && k !== "normal") x.deleteAttribute(k);
    const sv = typeof s === "number" ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s);
    x.applyMatrix4(m.compose(new THREE.Vector3(...p), q.setFromEuler(new THREE.Euler(...r)), sv));
    c.set(color);
    const n = x.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    x.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return x;
  });
  return mergeGeometries(geos)!;
}

const extrude = (s: THREE.Shape, depth: number, bevel: number) => {
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 16 });
  g.center();
  return g;
};
export function starGeo(r = 0.5, inner = 0.5, depth = 0.1, points = 5) {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    const q = i % 2 ? r * inner : r;
    s[i ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q);
  }
  s.closePath();
  return extrude(s, depth, r * 0.14);
}
export function heartGeo(k = 1) {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5 * k);
  s.bezierCurveTo(-0.75 * k, 0, -0.6 * k, 0.55 * k, -0.28 * k, 0.55 * k);
  s.bezierCurveTo(-0.1 * k, 0.55 * k, 0, 0.42 * k, 0, 0.3 * k);
  s.bezierCurveTo(0, 0.42 * k, 0.1 * k, 0.55 * k, 0.28 * k, 0.55 * k);
  s.bezierCurveTo(0.6 * k, 0.55 * k, 0.75 * k, 0, 0, -0.5 * k);
  return extrude(s, 0.14 * k, 0.1 * k);
}
function boltGeo(k = 1) {
  const s = new THREE.Shape();
  ([[0.12, 0.6], [-0.34, -0.06], [-0.04, -0.06], [-0.14, -0.6], [0.34, 0.12], [0.04, 0.12]] as const).forEach(([x, y], i) => s[i ? "lineTo" : "moveTo"](x * k, y * k));
  s.closePath();
  return extrude(s, 0.12 * k, 0.06 * k);
}

// --- Pilots ---------------------------------------------------------------------------------------

export type PilotId = "bunny" | "bear" | "cat" | "panda" | "unicorn";
export const PILOTS: { id: PilotId; cost: number }[] = [
  { id: "bunny", cost: 0 },
  { id: "bear", cost: 0 },
  { id: "cat", cost: 150 },
  { id: "panda", cost: 400 },
  { id: "unicorn", cost: 900 },
];

/** A big friendly head, facing +x (the way the ship flies). About 0.9 tall. */
export function makePilot(id: PilotId) {
  const g = new THREE.Group();
  const fur = { bunny: "#fff4ea", bear: "#c98a55", cat: "#ffab4a", panda: "#ffffff", unicorn: "#ffffff" }[id];
  const dark = { bunny: "#ffb3c4", bear: "#8f5a32", cat: "#ff8a1f", panda: "#262b45", unicorn: "#ffb3d1" }[id];
  const F = vinyl(fur, { roughness: 0.55, clearcoat: 0.3 });
  const D = vinyl(dark, { roughness: 0.55, clearcoat: 0.3 });
  const K = vinyl("#1a1f3d", { roughness: 0.15 });
  const W = glow("#ffffff");
  g.add(put(ball, F, [0, 0, 0], [0, 0, 0], [0.4, 0.38, 0.42]));
  g.add(put(ball, vinyl(id === "bear" ? "#ffe2c2" : "#ffffff", { roughness: 0.6 }), [0.3, -0.1, 0], [0, 0, 0], [0.15, 0.12, 0.17]));
  g.add(put(ball, id === "bunny" || id === "cat" || id === "unicorn" ? vinyl("#ff7d9c") : K, [0.44, -0.04, 0], [0, 0, 0], [0.035, 0.03, 0.045]));
  const ears: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    if (id === "panda") g.add(put(ball, D, [0.3, 0.06, s * 0.17], [0, s * 0.4, s * 0.4], [0.08, 0.12, 0.1]));
    g.add(put(ball, K, [0.36, 0.07, s * 0.16], [0, 0, 0], [0.045, 0.075, 0.06]));
    g.add(put(ball, W, [0.4, 0.1, s * 0.145], [0, 0, 0], 0.02));
    g.add(put(ball, vinyl("#ff9db0", { roughness: 0.7, clearcoat: 0 }), [0.3, -0.07, s * 0.27], [0, 0, 0], [0.04, 0.045, 0.06]));
    const ear = new THREE.Group();
    if (id === "bunny") {
      ear.position.set(-0.04, 0.3, s * 0.16);
      ear.add(put(ball, F, [0, 0.28, 0], [0, 0, 0], [0.08, 0.32, 0.11]), put(ball, D, [0.05, 0.28, 0], [0, 0, 0], [0.05, 0.24, 0.065]));
    } else if (id === "cat") {
      ear.position.set(0, 0.26, s * 0.24);
      ear.rotation.x = s * 0.35;
      ear.add(put(new THREE.ConeGeometry(0.15, 0.28, 24), F, [0, 0.12, 0]), put(new THREE.ConeGeometry(0.085, 0.18, 20), vinyl("#ff9db0"), [0.06, 0.1, 0]));
    } else if (id === "unicorn") {
      ear.position.set(-0.04, 0.28, s * 0.22);
      ear.rotation.x = s * 0.3;
      ear.add(put(new THREE.ConeGeometry(0.09, 0.24, 20), F, [0, 0.1, 0]));
    } else {
      ear.position.set(-0.02, 0.27, s * 0.27);
      ear.add(put(ball, D, [0, 0.05, 0], [0, 0, 0], [0.09, 0.13, 0.13]));
    }
    ears.push(ear);
    g.add(ear);
  }
  if (id === "cat") for (const [y, w] of [[0.36, 0.1], [0.3, 0.16]] as const) g.add(put(ball, D, [0.16, y - 0.02, 0], [0, 0, 0.5], [0.05, 0.03, w]));
  if (id === "unicorn") {
    g.add(put(new THREE.ConeGeometry(0.07, 0.38, 20), vinyl(SUN, { metalness: 0.5, roughness: 0.2 }), [0.2, 0.48, 0], [0, 0, -0.35]));
    ["#ff7d9c", "#ffc93d", "#5ce1c6", "#6c8bff"].forEach((c, i) => g.add(put(ball, vinyl(c), [-0.08 - i * 0.11, 0.36 - i * 0.15, 0], [0, 0, 0], [0.13, 0.13, 0.1])));
  }
  return { group: g, ears };
}

// --- Ships ----------------------------------------------------------------------------------------

export type TrailId = "tangerine" | "mint" | "sky" | "berry" | "rainbow";
export const TRAILS: { id: TrailId; cost: number; body: string; trim: string; trail: string[] }[] = [
  { id: "tangerine", cost: 0, body: "#fff7ec", trim: "#ff6b35", trail: ["#ff6b35", "#ffc93d", "#ffffff"] },
  { id: "mint", cost: 100, body: "#f0fffb", trim: "#16c7a3", trail: ["#5ce1c6", "#b8fff0", "#ffffff"] },
  { id: "sky", cost: 250, body: "#f2f6ff", trim: "#3d7bff", trail: ["#3d7bff", "#9cc4ff", "#ffffff"] },
  { id: "berry", cost: 400, body: "#fff3f7", trim: "#f0357f", trail: ["#f0357f", "#ffa3c7", "#ffffff"] },
  { id: "rainbow", cost: 1000, body: "#ffffff", trim: "#10163a", trail: ["#ff3d5a", "#ff9a2e", "#ffd93d", "#2fd08a", "#3d9bff", "#a06bff"] },
];

export type Hero = ReturnType<typeof makeHero>;

/** The ship, the moon buggy and the glider, with one pilot who hops between them. */
export function makeHero(pilot: PilotId, trail: TrailId) {
  const skin = TRAILS.find((t) => t.id === trail)!;
  const group = new THREE.Group();
  const B = vinyl(skin.body);
  const T = vinyl(skin.trim);
  const N = vinyl(INK);
  const Y = vinyl(SUN);

  const ship = new THREE.Group();
  const prof = [[0, 1.02], [0.1, 0.99], [0.24, 0.86], [0.38, 0.6], [0.47, 0.22], [0.49, -0.12], [0.45, -0.46], [0.34, -0.74], [0.26, -0.82], [0, -0.82]].reverse().map(([r, y]) => new THREE.Vector2(r, y));
  ship.add(put(new THREE.LatheGeometry(prof, 48), B, [0, 0, 0], [0, 0, -Math.PI / 2]));
  // Nose cap, stripe and engine bell
  const cap = [[0, 1.06], [0.12, 1.025], [0.27, 0.89], [0.385, 0.66], [0.4, 0.6], [0.36, 0.6]].reverse().map(([r, y]) => new THREE.Vector2(r, y));
  ship.add(put(new THREE.LatheGeometry(cap, 48), T, [0, 0, 0], [0, 0, -Math.PI / 2]));
  ship.add(put(new THREE.TorusGeometry(0.478, 0.04, 14, 48), T, [-0.22, 0, 0], [0, Math.PI / 2, 0]));
  ship.add(put(new THREE.CylinderGeometry(0.2, 0.3, 0.24, 32), N, [-0.9, 0, 0], [0, 0, -Math.PI / 2]));
  const fin = new THREE.Shape();
  fin.moveTo(0, 0);
  fin.quadraticCurveTo(-0.1, 0.42, -0.56, 0.52);
  fin.quadraticCurveTo(-0.5, 0.2, -0.52, 0);
  fin.closePath();
  const finGeo = new THREE.ExtrudeGeometry(fin, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 4, curveSegments: 12 });
  finGeo.translate(0, 0, -0.035);
  for (const a of [Math.PI / 2, -Math.PI / 2, 0]) {
    const f = new THREE.Group();
    f.add(put(finGeo, T, [-0.34, 0.36, 0]));
    f.rotation.x = a;
    ship.add(f);
  }
  ship.add(put(starGeo(0.16, 0.5, 0.03), Y, [-0.08, -0.12, 0.475], [0.25, 0, 0]));
  // Cockpit
  ship.add(put(new THREE.TorusGeometry(0.36, 0.055, 14, 40), N, [0.14, 0.38, 0], [Math.PI / 2, 0, 0], [1, 1, 1]));
  const glass = put(new THREE.SphereGeometry(0.5, 36, 24), new THREE.MeshPhysicalMaterial({ color: "#dff6ff", transparent: true, opacity: 0.2, roughness: 0.03, clearcoat: 1, metalness: 0, depthWrite: false }), [0.14, 0.66, 0], [0, 0, 0], [1.02, 1, 0.98]);
  glass.castShadow = false;
  glass.renderOrder = 3;
  ship.add(glass);
  const flame = new THREE.Group();
  flame.position.set(-1, 0, 0);
  const cone = new THREE.ConeGeometry(1, 1, 24, 1, true);
  cone.translate(0, 0.5, 0);
  const flames = ([[0.25, 1, skin.trail[0], 0.85], [0.17, 0.75, skin.trail[1], 0.95], [0.09, 0.5, "#ffffff", 1]] as const).map(([r, l, c, o]) => {
    const m = put(cone, glow(c, o), [0, 0, 0], [0, 0, Math.PI / 2], [r, l, r]);
    m.castShadow = false;
    flame.add(m);
    return m;
  });
  ship.add(flame);

  const buggy = new THREE.Group();
  buggy.add(put(box(1.7, 0.34, 0.9, 0.16), T, [0, 0, 0]), put(box(0.8, 0.24, 0.96, 0.1), B, [0.32, 0.18, 0]), put(box(0.16, 0.5, 0.86, 0.07), N, [-0.52, 0.38, 0]));
  for (const s of [-1, 1]) buggy.add(put(ball, glow("#fff3b8"), [0.84, 0.08, s * 0.26], [0, 0, 0], 0.1));
  const wheels: THREE.Object3D[] = [];
  for (const x of [-0.54, 0.54])
    for (const z of [-0.48, 0.48]) {
      const w = new THREE.Group();
      w.position.set(x, -0.26, z);
      w.add(put(new THREE.TorusGeometry(0.24, 0.12, 14, 28), N), put(new THREE.CylinderGeometry(0.15, 0.15, 0.16, 6), Y, [0, 0, 0], [Math.PI / 2, 0, 0]));
      wheels.push(w);
      buggy.add(w);
    }

  const glider = new THREE.Group();
  const wing = new THREE.BufferGeometry();
  // A folded paper plane: two broad wings and a keel.
  const P = [[1.25, 0.05, 0], [-0.95, 0.2, 1.25], [-0.8, 0.02, 0.12], [-0.95, 0.2, -1.25], [-0.8, 0.02, -0.12], [-0.8, -0.42, 0]];
  wing.setAttribute("position", new THREE.Float32BufferAttribute([0, 1, 2, 0, 4, 3, 0, 2, 5, 0, 5, 4].flatMap((i) => P[i]), 3));
  wing.computeVertexNormals();
  const paper = vinyl(skin.body, { side: THREE.DoubleSide, roughness: 0.7, clearcoat: 0.1 });
  glider.add(put(wing, paper), put(new THREE.BoxGeometry(1.9, 0.02, 0.05), T, [0.1, 0.06, 0.42], [0, 0.46, -0.03]), put(new THREE.BoxGeometry(1.9, 0.02, 0.05), T, [0.1, 0.06, -0.42], [0, -0.46, -0.03]));

  const { group: head, ears } = makePilot(pilot);
  const seat = new THREE.Group();
  seat.add(head);
  group.add(ship, buggy, glider, seat);

  const bubble = put(new THREE.SphereGeometry(1.45, 40, 28), new THREE.MeshPhysicalMaterial({ color: "#7fe9ff", transparent: true, opacity: 0.22, roughness: 0.05, clearcoat: 1, emissive: "#3fd0ff", emissiveIntensity: 0.35, depthWrite: false, iridescence: 1, iridescenceIOR: 1.5 }), [0.05, 0.2, 0]);
  bubble.castShadow = false;
  bubble.renderOrder = 4;
  group.add(bubble);
  return { group, ship, buggy, glider, seat, head, ears, wheels, flame, flames, bubble, trail: skin.trail, rainbow: trail === "rainbow" };
}

// --- Things in the sky ----------------------------------------------------------------------------

export const coinGeo = () =>
  paint([
    [new THREE.CylinderGeometry(0.34, 0.34, 0.09, 18), "#ffb81f", [0, 0, 0], [Math.PI / 2, 0, 0]],
    [new THREE.TorusGeometry(0.33, 0.05, 6, 18), "#ffd863"],
    [starGeo(0.19, 0.52, 0.1), "#fff0b0"],
  ]);

/** Red and white candy rod between two pods, with electricity crackling along it. Length is 1; scale the parts. */
export function makeBar() {
  const g = new THREE.Group();
  const time = { value: 0 };
  const rod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.13, 1, 18, 1),
    new THREE.ShaderMaterial({
      uniforms: { t: time, len: { value: 1 } },
      vertexShader: "varying vec2 u; varying vec3 n; void main(){u=uv; n=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",
      fragmentShader:
        "uniform float t,len; varying vec2 u; varying vec3 n; void main(){ float s=fract(u.y*len*1.3+u.x-t*1.4); float k=smoothstep(.46,.5,s)*smoothstep(1.,.96,s); vec3 c=mix(vec3(1.,.16,.3),vec3(1.),k); c*=.72+.4*max(0.,n.y*.6+n.z*.5+.3); gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}",
    }),
  );
  rod.castShadow = true;
  const bolt = new THREE.ShaderMaterial({
    uniforms: { t: time, len: { value: 1 }, seed: { value: Math.random() * 9 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: "varying vec2 u; void main(){u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",
    fragmentShader: `uniform float t,len,seed; varying vec2 u;
      float h(float x){return fract(sin(x*91.7+seed)*43758.5);}
      float zig(float y,float f){float s=floor(t*14.)+f*7.; float a=y*len*f; return mix(h(floor(a)+s),h(floor(a)+1.+s),fract(a))-.5;}
      void main(){ float x=(u.x-.5)*2.; float edge=smoothstep(0.,.08,u.y)*smoothstep(1.,.92,u.y);
        float d=abs(x-zig(u.y,2.4)*1.3*edge); float e=abs(x+zig(u.y,3.7)*1.5*edge);
        float a=smoothstep(.09,.02,d)+smoothstep(.06,.01,e)*.8; float g=smoothstep(.75,0.,min(d,e))*.34;
        gl_FragColor=vec4(mix(vec3(1.,.25,.4),vec3(1.,.95,.75),clamp(a,0.,1.)),clamp(a+g,0.,1.)); }`,
  });
  const plane = new THREE.PlaneGeometry(1.1, 1);
  const arcs = [0, Math.PI / 2].map((r) => {
    const m = new THREE.Mesh(plane, bolt);
    m.rotation.y = r;
    m.renderOrder = 2;
    return m;
  });
  const pods = [-1, 1].map((s) => {
    const p = new THREE.Group();
    p.add(put(ball, vinyl(INK), [0, 0, 0], [0, 0, 0], 0.3), put(new THREE.TorusGeometry(0.3, 0.07, 12, 30), vinyl(CORAL, { emissive: CORAL, emissiveIntensity: 0.4 }), [0, -s * 0.05, 0], [Math.PI / 2, 0, 0]), put(ball, glow("#ffe08a"), [0, s * 0.2, 0], [0, 0, 0], 0.15));
    return p;
  });
  g.add(rod, ...arcs, ...pods);
  const set = (len: number) => {
    rod.scale.y = len;
    arcs.forEach((a) => (a.scale.y = len));
    pods.forEach((p, i) => (p.position.y = ((i ? 1 : -1) * len) / 2));
    (rod.material as THREE.ShaderMaterial).uniforms.len.value = len;
    bolt.uniforms.len.value = len;
  };
  return { group: g, set, time };
}

export const PICKUP_COLOR: Record<PickupKind, string> = { shield: "#35c8ff", magnet: "#ff3d5a", double: "#ffb81f", turbo: "#ff6b35", heart: "#ff4d7d", box: "#16c7a3" };
export function makePickup(kind: PickupKind) {
  const g = new THREE.Group();
  const col = PICKUP_COLOR[kind];
  const inner = new THREE.Group();
  if (kind === "heart") inner.add(put(heartGeo(0.8), vinyl(col)));
  if (kind === "turbo") inner.add(put(boltGeo(0.85), vinyl(SUN)));
  if (kind === "magnet") {
    inner.add(put(new THREE.TorusGeometry(0.27, 0.1, 14, 28, Math.PI), vinyl(col), [0, 0.05, 0]));
    for (const s of [-1, 1]) inner.add(put(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 18), vinyl(col), [s * 0.27, -0.05, 0]), put(new THREE.CylinderGeometry(0.102, 0.102, 0.13, 18), vinyl("#ffffff"), [s * 0.27, -0.2, 0]));
  }
  if (kind === "shield") {
    const s = new THREE.Shape();
    s.moveTo(0, 0.44);
    s.quadraticCurveTo(0.2, 0.3, 0.38, 0.3);
    s.quadraticCurveTo(0.4, -0.2, 0, -0.44);
    s.quadraticCurveTo(-0.4, -0.2, -0.38, 0.3);
    s.quadraticCurveTo(-0.2, 0.3, 0, 0.44);
    inner.add(put(extrude(s, 0.1, 0.05), vinyl(col)), put(starGeo(0.17, 0.5, 0.05), vinyl("#ffffff"), [0, 0, 0.12]), put(starGeo(0.17, 0.5, 0.05), vinyl("#ffffff"), [0, 0, -0.12]));
  }
  if (kind === "double") for (const s of [-1, 1]) inner.add(put(new THREE.CylinderGeometry(0.27, 0.27, 0.12, 28), vinyl("#ffb81f", { metalness: 0.4 }), [s * 0.14, s * 0.1, s * 0.1], [Math.PI / 2, 0, 0]), put(starGeo(0.15, 0.5, 0.04), vinyl("#fff0b0"), [s * 0.14, s * 0.1, s * 0.1 + s * 0.08]));
  if (kind === "box") {
    inner.add(put(box(0.7, 0.6, 0.7, 0.08), vinyl(col)), put(box(0.18, 0.63, 0.73, 0.03), vinyl(SUN)), put(box(0.73, 0.63, 0.18, 0.03), vinyl(SUN)));
    for (const s of [-1, 1]) inner.add(put(new THREE.TorusGeometry(0.12, 0.045, 10, 22), vinyl(SUN), [s * 0.12, 0.4, 0], [0, 0, s * 0.5]));
  }
  g.add(inner);
  const shell = put(new THREE.SphereGeometry(0.78, 32, 22), new THREE.MeshPhysicalMaterial({ color: "#ffffff", transparent: true, opacity: 0.16, roughness: 0.04, clearcoat: 1, emissive: col, emissiveIntensity: 0.45, depthWrite: false }));
  shell.castShadow = false;
  shell.renderOrder = 3;
  const ring = put(new THREE.TorusGeometry(0.84, 0.045, 10, 48), glow(col));
  ring.castShadow = false;
  g.add(shell, ring);
  return { group: g, inner, ring };
}

export function makeComet() {
  const g = new THREE.Group();
  const rock = put(new THREE.IcosahedronGeometry(0.52, 1), vinyl("#7a4a5c", { flatShading: true, roughness: 0.7, clearcoat: 0.2, emissive: "#ff5a1f", emissiveIntensity: 0.3 }));
  const cone = new THREE.ConeGeometry(1, 1, 22, 1, true);
  cone.translate(0, 0.5, 0);
  const tails = ([[0.56, 3.4, "#ff6b35", 0.7], [0.4, 2.5, "#ffc93d", 0.85], [0.22, 1.6, "#ffffff", 0.95]] as const).map(([r, l, c, o]) => {
    const m = put(cone, glow(c, o), [0.05, 0, 0], [0, 0, -Math.PI / 2], [r, l, r]);
    m.castShadow = false;
    return m;
  });
  g.add(rock, ...tails);
  return { group: g, rock, tails };
}

// --- Scenery, one kit per world -------------------------------------------------------------------

const cone = (r: number, h: number, n = 9) => new THREE.ConeGeometry(r, h, n);
const cyl = (a: number, b: number, h: number, n = 9) => new THREE.CylinderGeometry(a, b, h, n);
const blob = new THREE.IcosahedronGeometry(1, 2);

export const sceneryGeos = () => [
  // Meadow: round trees and flowers
  paint([[cyl(0.14, 0.2, 1.1), "#a56a43", [0, 0.5, 0]], [blob, "#2fbf7b", [0, 1.75, 0], [0, 0, 0], [0.95, 1, 0.95]], [blob, "#58d68d", [0.55, 1.25, 0.35], [0, 0, 0], 0.55], [blob, "#8fe88f", [-0.4, 2.2, 0.3], [0, 0, 0], 0.42], [blob, "#ff7d9c", [1.25, 0.18, 0.8], [0, 0, 0], 0.18], [blob, "#ffd93d", [-1.05, 0.15, 0.9], [0, 0, 0], 0.15]]),
  // Candy land: lollipops and gumdrops
  paint([[cyl(0.08, 0.08, 2.2), "#ffffff", [0, 1, 0]], [cyl(0.85, 0.85, 0.24, 26), "#ff4d7d", [0, 2.6, 0], [Math.PI / 2, 0, 0]], [new THREE.TorusGeometry(0.55, 0.13, 8, 26), "#fff1d6", [0, 2.6, 0.06]], [blob, "#ffffff", [0, 2.6, 0.1], [0, 0, 0], [0.18, 0.18, 0.1]], [new THREE.SphereGeometry(0.5, 14, 8, 0, 7, 0, 1.6), "#ffc93d", [1.2, 0, 0.5]], [new THREE.SphereGeometry(0.36, 14, 8, 0, 7, 0, 1.6), "#5ce1c6", [-1, 0, 0.8]]]),
  // Moon: craters, crystals and a little flag
  paint([[new THREE.TorusGeometry(0.85, 0.26, 7, 20), "#8e9ad6", [0, 0.02, 0], [Math.PI / 2, 0, 0]], [cone(0.26, 1.7, 5), "#6c8bff", [1.5, 0.8, -0.2], [0, 0, -0.12]], [cone(0.18, 1.1, 5), "#a9c0ff", [1.9, 0.5, 0.15], [0, 0, -0.35]], [cone(0.16, 0.9, 5), "#5ce1c6", [1.12, 0.42, 0.2], [0, 0, 0.3]], [blob, "#aab5e8", [-1.4, 0.15, 0.4], [0, 0, 0], [0.42, 0.3, 0.36]]]),
  // Ice: snowy pines and frozen shards
  paint([[cyl(0.13, 0.17, 0.6), "#7b5b50", [0, 0.25, 0]], [cone(0.95, 1.2, 10), "#1c9c94", [0, 1.05, 0]], [cone(0.74, 1.05, 10), "#29b8aa", [0, 1.75, 0]], [cone(0.5, 0.9, 10), "#ffffff", [0, 2.4, 0]], [cone(0.3, 1.3, 5), "#a8fff0", [1.35, 0.6, 0.3], [0, 0, -0.2]], [cone(0.2, 0.8, 5), "#ffffff", [1.7, 0.36, 0.5], [0, 0, -0.4]]]),
];
export const cloudGeo = () => paint(([[-1.1, 0, 0.62], [-0.35, 0.25, 0.85], [0.55, 0.12, 0.72], [1.25, -0.08, 0.45]] as const).map(([x, y, s]) => [blob, "#ffffff", [x, y, 0], [0, 0, 0], [s, s * 0.86, s]]));

export function sign(text: string, sub: string, color: string) {
  const c = document.createElement("canvas");
  c.width = 768;
  c.height = 192;
  const g = c.getContext("2d")!;
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(0, 0, 768, 192, 56);
  g.fill();
  g.textAlign = "center";
  g.fillStyle = color === SUN ? INK : "#ffffff";
  g.font = '800 72px "Unbounded Variable", sans-serif';
  g.fillText(text, 384, 92, 690);
  g.font = '800 46px "Nunito Sans Variable", sans-serif';
  g.fillText(sub, 384, 154, 690);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
