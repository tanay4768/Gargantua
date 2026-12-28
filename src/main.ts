import { Vector2, WebGLRenderer, WebGLRenderTarget } from 'three';
import { runBench } from './bench';
import { BlackHole, type Mode } from './blackhole';
import { createCamera, createControls, createOpeningMove, fitCamera, placeCamera } from './camera';
import { Picture } from './post';
import { AdaptiveQuality, detailLimit, pixelRatio, startScale } from './quality';

const query = new URLSearchParams(location.search);
const renderer = new WebGLRenderer({
  antialias: false,
  powerPreference: query.get('gpu') === 'high' ? 'high-performance' : 'default',
});
document.body.append(renderer.domElement);
const hole = new BlackHole();
const picture = new Picture(hole);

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
  picture.glow = 0; // the tests measure sharp edges
  picture.setSize(size, size);
  picture.render(renderer, camera, target);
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
  const progress = (done: number, total: number): void => {
    output.textContent = `Measuring ${done + 1} of ${total}. Please keep this page open.`;
  };
  void runBench(renderer, hole, picture, progress, Number(query.get('scale') ?? 1)).then((result) => {
    output.textContent = JSON.stringify(result, null, 2);
  });
} else if (query.has('capture')) {
  Object.assign(window, { capture });
} else {
  const camera = createCamera();
  const controls = createControls(camera, renderer.domElement);
  const openingMove = createOpeningMove(camera, controls, renderer.domElement);
  const drawingSize = new Vector2();
  let quality: AdaptiveQuality | undefined;
  const touch = matchMedia('(pointer: coarse)').matches;
  const resize = (): void => {
    const pagePixels = window.innerWidth * window.innerHeight;
    renderer.setPixelRatio(pixelRatio(pagePixels, window.devicePixelRatio, touch));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.getDrawingBufferSize(drawingSize);
    const pixels = drawingSize.x * drawingSize.y;
    quality ??= new AdaptiveQuality(startScale(pixels, touch));
    quality.detailLimit = detailLimit(pixels);
    picture.setSize(drawingSize.x, drawingSize.y, quality.scale);
    fitCamera(camera, window.innerWidth / window.innerHeight);
  };
  window.addEventListener('resize', resize);
  resize();
  let showSpeed: ((ms: number, scale: number) => void) | undefined;
  if (query.has('tune')) {
    void import('./tune').then(({ addTuningPanel }) => (showSpeed = addTuningPanel(hole, picture)));
  }
  let last = 0;
  renderer.setAnimationLoop((now) => {
    const ms = now - last;
    last = now;
    if (quality!.frame(ms)) picture.setSize(drawingSize.x, drawingSize.y, quality!.scale);
    showSpeed?.(ms, quality!.scale);
    hole.time = (now / 1000) * TIME_SPEED;
    openingMove(now / 1000);
    controls.update();
    picture.render(renderer, camera);
  });
}
