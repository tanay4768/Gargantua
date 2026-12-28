import {
  Matrix3,
  type PerspectiveCamera,
  Vector2,
  Vector3,
  Vector4,
  type Texture,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import { FullscreenPass } from './fullscreen';
import { createNoise } from './noise';
import fragmentShader from './shaders/blackhole.frag?raw';

/** Must match the MODE_ constants in blackhole.frag. */
export const MODES = { grid: 0, checker: 1, disk: 2, radius: 3, stars: 4 } as const;
export type Mode = keyof typeof MODES;

/** Solid bodies in slightly tilted circular orbits. Angles are in radians. */
const BODIES = [
  { distance: 13.5, radius: 0.55, tilt: 0.16, start: 2.75 },
  { distance: 9.5, radius: 0.15, tilt: -0.3, start: 0.9 },
] as const;

/** Bends the light and draws the disk and stars, as raw light before glow and exposure. */
export class BlackHole {
  mode: Mode = 'disk';
  /** Time since the start, where 1 is the time light takes to cross one horizon radius. */
  time = 0;
  /**
   * How strongly the approaching side is brightened: 0 is the film's look, 1 is full physics.
   * 0.8 was chosen by the owner at the step 4 checkpoint.
   */
  beaming = 0.8;
  /** Hottest part of the disk, in kelvin. It sets the color, not the brightness. */
  temperature = 4800;
  /** 0 is a tidy disk, 1 is torn into smoke toward the outer edge. */
  smoke = 0.25;

  private noise: Texture | undefined;

  private readonly pass = new FullscreenPass(fragmentShader, {
    uCameraPos: { value: new Vector3() },
    uCameraBasis: { value: new Matrix3() },
    uViewScale: { value: new Vector2() },
    uMode: { value: 0 },
    uTime: { value: 0 },
    uBeaming: { value: 0 },
    uPeakTemperature: { value: 0 },
    uSmoke: { value: 0 },
    uNoise: { value: null as Texture | null },
    uBodies: { value: BODIES.map(() => new Vector4()) },
  });

  render(renderer: WebGLRenderer, camera: PerspectiveCamera, target: WebGLRenderTarget | null): void {
    camera.updateMatrixWorld();
    const u = this.pass.uniforms;
    u.uCameraPos.value.setFromMatrixPosition(camera.matrixWorld);
    u.uCameraBasis.value.setFromMatrix4(camera.matrixWorld);
    const vertical = Math.tan((camera.fov * Math.PI) / 360);
    u.uViewScale.value.set(vertical * camera.aspect, vertical);
    u.uMode.value = MODES[this.mode];
    u.uTime.value = this.time;
    u.uBeaming.value = this.beaming;
    u.uPeakTemperature.value = this.temperature;
    u.uSmoke.value = this.smoke;
    u.uNoise.value = this.noise ??= createNoise(renderer);
    BODIES.forEach(({ distance, radius, tilt, start }, i) => {
      // Same orbit speed and direction as the gas at this distance.
      const angle = start - this.time * Math.sqrt(0.5 / distance ** 3);
      u.uBodies.value[i]!.set(
        distance * Math.cos(angle) * Math.cos(tilt),
        distance * Math.cos(angle) * Math.sin(tilt),
        distance * Math.sin(angle),
        radius,
      );
    });
    this.pass.render(renderer, target);
  }
}
