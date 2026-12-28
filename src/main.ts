import { WebGLRenderer, WebGLRenderTarget } from 'three';
import { runBench } from './bench';
import { BlackHole, type Mode } from './blackhole';
import { createCamera, createControls, placeCamera } from './camera';

const query = new URLSearchParams(location.search);
const renderer = new WebGLRenderer({
  antialias: false,
  powerPreference: query.get('gpu') === 'high' ? 'high-performance' : 'default',
});
document.body.append(renderer.domElement);
const hole = new BlackHole();

/** Disk time per second. At 4, the inner edge takes about 12 seconds to go round. */
const TIME_SPEED = 4;

/** Used by tests/render.spec.ts: draws one view off screen and returns its gray levels, bottom row first. */
function capture(
  mode: Mode,
  distance: number,
  elevation: number,
  fov: number,
  size: number,
): number[] {
  hole.mode = mode;
  const camera = createCamera(1, fov);
  placeCamera(camera, distance, elevation);
  const target = new WebGLRenderTarget(size, size, { depthBuffer: false });
  hole.render(renderer, camera, target);
  const pixels = new Uint8Array(size * size * 4);
  renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
  target.dispose();
  const gray: number[] = [];
  for (let i = 0; i < pixels.length; i += 4) gray.push(pixels[i]!);
  return gray;
}

if (query.has('bench')) {
  const output = document.createElement('pre');
  output.textContent = 'Measuring…';
  document.body.replaceChildren(output);
  void runBench(renderer, hole, Number(query.get('scale') ?? 1)).then((result) => {
    output.textContent = JSON.stringify(result, null, 2);
  });
} else if (query.has('capture')) {
  Object.assign(window, { capture });
} else {
  const camera = createCamera();
  const controls = createControls(camera, renderer.domElement);
  const resize = (): void => {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
  };
  window.addEventListener('resize', resize);
  resize();
  if (query.has('tune')) void import('./tune').then(({ addTuningPanel }) => addTuningPanel(hole));
  renderer.setAnimationLoop((now) => {
    hole.time = (now / 1000) * TIME_SPEED;
    controls.update();
    hole.render(renderer, camera);
  });
}
