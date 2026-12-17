// @edgemodders/world-view: the lighting every 3D view shares (REDcode issue #31, from EDGEmat): an
// environment for reflections, tone mapping, and a light the modder controls. Without an environment a
// metal (metalness 1) has nothing to reflect and draws near black; without tone mapping highlights clip.

import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { outdoorEnvironment } from "./outdoors";

/** What shiny things reflect: a soft white room, or a street with sky, towers and ground. */
export type Surroundings = "room" | "outdoors";

/** The light a modder sets: how bright, and whether it comes from the camera or stays put while the model turns. */
export interface LightSettings {
  /** 0.25 to 4, 1 the default. */
  brightness: number;
  /** "camera": the key light follows the view (the old behaviour). "fixed": it stays where it was, so turning the model shows how its shine moves. */
  mode: "camera" | "fixed";
  /** What the modder picked to reflect; undefined leaves it to the view (`Stage.suggest`), which starts in the room. */
  surroundings?: Surroundings;
}

export const DefaultLight: LightSettings = { brightness: 1, mode: "camera" };

/** The steps the Light control offers. */
export const BrightnessSteps = [0.5, 1, 1.5, 2.5];

export interface Stage {
  readonly settings: LightSettings;
  set(settings: Partial<LightSettings>): void;
  /** What is reflected now: the modder's pick, else the view's suggestion. */
  readonly surroundings: Surroundings;
  /** What suits what is shown (outdoors for car paint), used until the modder picks one. */
  suggest(surroundings: Surroundings): void;
  /** Called when what is reflected changes, for a control that shows it. */
  onSurroundings?: (surroundings: Surroundings) => void;
  /** Call each frame before rendering: a camera light moves with the camera. */
  update(camera: THREE.Camera): void;
  dispose(): void;
}

/** Lights a scene for a renderer: environment, tone mapping, a hemisphere fill and a key light. */
export function createStage(renderer: THREE.WebGLRenderer, scene: THREE.Scene, initial: Partial<LightSettings> = {}): Stage {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.04).texture;
  room.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    (m.material as THREE.Material | undefined)?.dispose?.();
  });
  const fill = new THREE.HemisphereLight(0xffffff, 0x3a3f4a, 0.9);
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(2, 4, 3);
  scene.add(fill, key, key.target);
  const settings: LightSettings = { ...DefaultLight, ...initial };
  let suggested: Surroundings = "room";
  /** Made the first time it is shown. */
  let street: THREE.WebGLRenderTarget | undefined;
  const shown = (): Surroundings => (settings.surroundings === "room" || settings.surroundings === "outdoors" ? settings.surroundings : suggested);
  /** A directional light needs only a direction: where it comes from, as a unit vector. A fixed light keeps the one it had. */
  const from = new THREE.Vector3(2, 4, 3).normalize();
  const apply = () => {
    const b = Math.min(4, Math.max(0.25, settings.brightness));
    renderer.toneMappingExposure = 0.8 * b;
    const out = shown() === "outdoors";
    if (out) street ??= outdoorEnvironment(renderer);
    scene.environment = out ? street!.texture : env;
    // Outdoors as bright as the owner matched it to the game's daylight on a car (2026-12-17).
    scene.environmentIntensity = out ? 0.74 : 0.45;
    fill.intensity = 0.6;
    key.intensity = 1.4;
  };
  apply();
  /** Over the viewer's shoulder, in the camera's frame: up, a little right, a little behind. */
  const shoulder = new THREE.Vector3(0.45, 0.8, 0.4).normalize();
  const stage: Stage = {
    get settings() {
      return { ...settings };
    },
    get surroundings() {
      return shown();
    },
    set(next) {
      const was = shown();
      Object.assign(settings, next);
      apply();
      if (shown() !== was) stage.onSurroundings?.(shown());
    },
    suggest(next) {
      const was = shown();
      suggested = next;
      if (shown() === was) return;
      apply();
      stage.onSurroundings?.(shown());
    },
    update(camera) {
      // A camera light turns with the view; a fixed one keeps the direction it last had.
      if (settings.mode === "camera") from.copy(shoulder).applyQuaternion(camera.quaternion);
      key.target.position.set(0, 0, 0);
      key.position.copy(from).multiplyScalar(100);
      key.target.updateMatrixWorld();
    },
    dispose() {
      scene.remove(fill, key, key.target);
      scene.environment = null;
      env.dispose();
      street?.dispose();
      pmrem.dispose();
    },
  };
  return stage;
}
