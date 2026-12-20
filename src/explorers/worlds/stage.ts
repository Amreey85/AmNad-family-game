/** Shared scene set-up for explorer worlds: lights, look, shadows, camera. */
import { applyLook } from '../../engine/look';
import { Camera, Color3, DirectionalLight, HemisphericLight, Scene, ShadowGenerator, TargetCamera, Vector3 } from '../../engine/babylon';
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
  fitCameraToScreen(scene, camera, 0.78);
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

/**
 * Keep the same world width in view on tall screens (phones and iPads held
 * upright). Worlds are framed for a 4:3 landscape tablet; below that aspect we
 * lock the horizontal field of view instead of the vertical one, so nothing
 * important slides off the sides in portrait.
 */
export const DESIGN_ASPECT = 4 / 3;
export function portraitFov(verticalFov: number, aspect: number): { mode: 'vertical' | 'horizontal'; fov: number } {
  if (aspect >= DESIGN_ASPECT) return { mode: 'vertical', fov: verticalFov };
  const horizontal = 2 * Math.atan(Math.tan(verticalFov / 2) * DESIGN_ASPECT);
  return { mode: 'horizontal', fov: horizontal };
}
export function fitCameraToScreen(scene: Scene, camera: TargetCamera, verticalFov: number): void {
  let last = -1;
  scene.onBeforeRenderObservable.add(() => {
    const aspect = scene.getEngine().getAspectRatio(camera);
    if (Math.abs(aspect - last) < 0.001) return;
    last = aspect;
    const f = portraitFov(verticalFov, aspect);
    camera.fovMode = f.mode === 'vertical' ? Camera.FOVMODE_VERTICAL_FIXED : Camera.FOVMODE_HORIZONTAL_FIXED;
    camera.fov = f.fov;
  });
}
