import { PerspectiveCamera } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const MIN_DISTANCE = 4;
export const MAX_DISTANCE = 40;
export const OPENING_VIEW = { distance: 15, elevation: 8 };
const FIELD_OF_VIEW = 50;

/** Puts a camera at a distance from the hole and an elevation in degrees, facing the hole. */
export function placeCamera(camera: PerspectiveCamera, distance: number, elevation: number): void {
  const e = (elevation * Math.PI) / 180;
  camera.position.set(0, distance * Math.sin(e), distance * Math.cos(e));
  camera.lookAt(0, 0, 0);
}

export function createCamera(aspect = 1, fov = FIELD_OF_VIEW): PerspectiveCamera {
  const camera = new PerspectiveCamera(fov, aspect);
  placeCamera(camera, OPENING_VIEW.distance, OPENING_VIEW.elevation);
  return camera;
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
