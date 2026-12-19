/** Shared scene set-up for explorer worlds: lights, look, shadows, camera. */
import { applyLook } from '../../engine/look';
import { Color3, DirectionalLight, HemisphericLight, Scene, ShadowGenerator, TargetCamera, Vector3 } from '../../engine/babylon';
import type { EngineHost } from '../../engine/EngineHost';
import { MaterialLibrary } from '../../engine/materials';
import { Particles } from '../../effects/Particles';
import type { Rig } from '../../characters/models';

export interface WorldStage {
  scene: Scene;
  camera: TargetCamera;
  mats: MaterialLibrary;
  shadows: ShadowGenerator | null;
  particles: Particles;
  low: boolean;
}

export function createStage(host: EngineHost, name: string, skyTop = '#8FD3FF'): WorldStage {
  const low = host.quality === 'low';
  const scene = new Scene(host.engine);
  scene.skipPointerMovePicking = true;
  const camera = new TargetCamera(`${name}Cam`, new Vector3(0, 10, -20), scene);
  camera.fov = 0.78;
  camera.minZ = 0.3;
  camera.maxZ = 600;
  const hemi = new HemisphericLight(`${name}Hemi`, new Vector3(0.2, 1, -0.3), scene);
  const sun = new DirectionalLight(`${name}Sun`, new Vector3(0.4, -1, 0.5), scene);
  sun.position.set(-20, 40, -25);
  applyLook(scene, hemi, sun, low);
  scene.clearColor = Color3.FromHexString(skyTop).toColor4(1);
  scene.fogColor = Color3.FromHexString('#DFF2FF');
  scene.fogStart = 60;
  scene.fogEnd = 220;
  const mats = new MaterialLibrary(scene);
  let shadows: ShadowGenerator | null = null;
  if (!low) {
    shadows = new ShadowGenerator(1024, sun);
    shadows.usePoissonSampling = true;
    shadows.setDarkness(0.4);
    sun.autoCalcShadowZBounds = true;
  }
  const particles = new Particles(scene, low);
  return { scene, camera, mats, shadows, particles, low };
}

export function castShadows(stage: WorldStage, rig: Rig): void {
  if (stage.shadows) rig.meshes.forEach((m) => stage.shadows!.addShadowCaster(m, false));
}
