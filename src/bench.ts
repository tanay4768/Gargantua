import { WebGLRenderTarget, type WebGLRenderer } from 'three';
import { createCamera, placeCamera } from './camera';
import type { Picture } from './post';

const WIDTH = 1920;
const HEIGHT = 1080;
const VIEWS = [
  { name: 'opening', distance: 15, elevation: 8 },
  { name: 'close', distance: 4, elevation: 8 },
  { name: 'far', distance: 40, elevation: 8 },
];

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
  picture: Picture,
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
  for (const { name, distance, elevation } of VIEWS) {
    placeCamera(camera, distance, elevation);
    for (let i = 0; i < 10; i++) draw(framesPerSample); // let the GPU reach full speed
    const times: number[] = [];
    for (let i = 0; i < samples; i++) {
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
