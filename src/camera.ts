import { PerspectiveCamera } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const MIN_DISTANCE = 4;
export const MAX_DISTANCE = 40;
/** Low over the disk, where the arch over the shadow is clearest. */
const OPENING = { distance: 17, elevation: 5 };
const FAR_START = { distance: 30, elevation: 1.5 };
const OPENING_SECONDS = 7;
const FIELD_OF_VIEW = 50;
/** Tangent of the narrowest half-width of view, so tall phone screens still show the disk. */
const MIN_HALF_WIDTH = 0.5;

/** Puts a camera at a distance from the hole and an elevation in degrees, facing the hole. */
export function placeCamera(camera: PerspectiveCamera, distance: number, elevation: number): void {
  const e = (elevation * Math.PI) / 180;
  camera.position.set(0, distance * Math.sin(e), distance * Math.cos(e));
  camera.lookAt(0, 0, 0);
}

export function createCamera(aspect = 1, fov = FIELD_OF_VIEW): PerspectiveCamera {
  const camera = new PerspectiveCamera(fov, aspect);
  placeCamera(camera, OPENING.distance, OPENING.elevation);
  return camera;
}

/** Fits the view to the screen shape, widening it on tall screens. */
export function fitCamera(camera: PerspectiveCamera, aspect: number): void {
  const usual = Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
  camera.aspect = aspect;
  camera.fov = (Math.atan(Math.max(usual, MIN_HALF_WIDTH / aspect)) * 360) / Math.PI;
}

/** Drag or swipe to orbit, scroll or pinch to zoom. */
export function createControls(camera: PerspectiveCamera, element: HTMLElement): OrbitControls {
  const controls = new OrbitControls(camera, element);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = MIN_DISTANCE;
  controls.maxDistance = MAX_DISTANCE;
  return controls;
}

/**
 * The opening move: glides in from far away and stops for good as soon as the visitor takes over.
 * Returns a function to call every frame with the time in seconds.
 */
export function createOpeningMove(
  camera: PerspectiveCamera,
  controls: OrbitControls,
  element: HTMLElement,
): (seconds: number) => void {
  let playing = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let start: number | undefined;
  const stop = (): void => {
    playing = false;
  };
  controls.addEventListener('start', stop);
  element.addEventListener('wheel', stop, { passive: true });

  return (seconds) => {
    if (!playing) return;
    start ??= seconds;
    const t = Math.min((seconds - start) / OPENING_SECONDS, 1);
    const eased = 1 - (1 - t) ** 3; // fast at first, then settles gently
    placeCamera(
      camera,
      FAR_START.distance + (OPENING.distance - FAR_START.distance) * eased,
      FAR_START.elevation + (OPENING.elevation - FAR_START.elevation) * eased,
    );
    if (t === 1) stop();
  };
}
