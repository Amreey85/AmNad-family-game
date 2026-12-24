import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { PILOTS, makePilot, type PilotId } from "./models.ts";

/** Little 3D portraits of the pilots for the hangar, drawn once and kept as pictures. */
let cache: Record<PilotId, string> | null = null;
export function portraits() {
  if (cache) return cache;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(160, 160, false);
  r.toneMapping = THREE.NeutralToneMapping;
  const pm = new THREE.PMREMGenerator(r);
  const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
  cam.position.set(3, 0.55, 1.5);
  cam.lookAt(0, 0.14, 0);
  cache = Object.fromEntries(
    PILOTS.map(({ id }) => {
      const s = new THREE.Scene();
      s.environment = env;
      s.environmentIntensity = 0.7;
      const l = new THREE.DirectionalLight("#fff4e0", 2);
      l.position.set(3, 4, 3);
      s.add(l, makePilot(id).group);
      r.render(s, cam);
      return [id, r.domElement.toDataURL()];
    }),
  ) as Record<PilotId, string>;
  env.dispose();
  pm.dispose();
  r.dispose();
  r.forceContextLoss();
  return cache;
}
