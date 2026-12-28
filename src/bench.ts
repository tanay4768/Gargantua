import { WebGLRenderTarget, type WebGLRenderer } from 'three';
import { createCamera, placeCamera } from './camera';
import type { BlackHole, Mode } from './blackhole';
import type { Picture } from './post';

const WIDTH = 1920;
const HEIGHT = 1080;
const OPENING = { distance: 15, elevation: 8 };
const VIEWS: { name: string; distance: number; elevation: number; mode?: Mode; fine?: boolean }[] = [
  { name: 'opening', ...OPENING },
  { name: 'close', distance: 4, elevation: 8 },
  { name: 'far', distance: 40, elevation: 8 },
  // Parts of the opening view, to see where the time goes.
  { name: 'bending only', ...OPENING, mode: 'grid' },
  { name: 'bending, stars, glow', ...OPENING, mode: 'stars' },
  { name: 'fewer samples', ...OPENING, fine: false },
];
/** Slow devices stop early, so that the whole test stays under a minute. */
const WARM_UP_MS = 1000;
const MEASURE_MS = 6000;
const FEWEST_SAMPLES = 10;

export interface BenchResult {
  gpu: string;
  size: string;
  views: { name: string; medianMs: number; p95Ms: number }[];
}

export function gpuName(renderer: WebGLRenderer): string {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}

/**
 * Times the picture at 1080p, whatever the window size.
 *
 * Screens cap the visible frame rate, so this draws off screen and reads one pixel back,
 * which makes the CPU wait until the GPU has really finished. Each sample is several frames
 * long so that the cost of reading back stays small.
 *
 * To check the timer itself, pass scale 2: four times the pixels should take about four times as long.
 */
export async function runBench(
  renderer: WebGLRenderer,
  hole: BlackHole,
  picture: Picture,
  progress: (done: number, total: number) => void,
  scale = 1,
  samples = 40,
  framesPerSample = 8,
): Promise<BenchResult> {
  const width = WIDTH * scale;
  const height = HEIGHT * scale;
  const target = new WebGLRenderTarget(width, height, { depthBuffer: false });
  picture.setSize(width, height);
  const camera = createCamera(WIDTH / HEIGHT);
  const pixel = new Uint8Array(4);
  const draw = (frames: number): number => {
    const start = performance.now();
    for (let i = 0; i < frames; i++) picture.render(renderer, camera, target);
    renderer.readRenderTargetPixels(target, 0, 0, 1, 1, pixel);
    return (performance.now() - start) / frames;
  };

  const views: BenchResult['views'] = [];
  for (const [done, { name, distance, elevation, mode = 'disk', fine = true }] of VIEWS.entries()) {
    progress(done, VIEWS.length);
    await new Promise((next) => setTimeout(next, 50)); // lets the browser show the progress
    placeCamera(camera, distance, elevation);
    hole.mode = mode;
    hole.fine = fine;
    const warmUp = performance.now();
    for (let i = 0; i < 10 && performance.now() - warmUp < WARM_UP_MS; i++) draw(framesPerSample);
    const start = performance.now();
    const times: number[] = [];
    for (let i = 0; i < samples; i++) {
      if (i >= FEWEST_SAMPLES && performance.now() - start > MEASURE_MS) break;
      times.push(draw(framesPerSample));
      await new Promise((done) => setTimeout(done));
    }
    times.sort((a, b) => a - b);
    const at = (p: number): number => Number(times[Math.floor(times.length * p)]!.toFixed(2));
    views.push({ name, medianMs: at(0.5), p95Ms: at(0.95) });
  }
  target.dispose();
  return { gpu: gpuName(renderer), size: `${width}x${height}`, views };
}
