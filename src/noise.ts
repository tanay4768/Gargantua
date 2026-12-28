import {
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  type Texture,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { FullscreenPass } from './fullscreen';

const SIZE = 512;

const shader = `
precision highp float;
in vec2 vScreen;
out vec4 outColor;

float hash(ivec2 cell, int seed) {
  uint h = uint(cell.x) * 374761393u + uint(cell.y) * 668265263u + uint(seed) * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return float((h ^ (h >> 16)) & 0xffffu) / 65535.0;
}

// Smooth random values that repeat after \`wrap\` cells, so the image tiles without a seam.
float noise(vec2 p, ivec2 wrap, int seed) {
  ivec2 a = ivec2(floor(p));
  vec2 f = p - floor(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  ivec2 b = (a + 1) % wrap;
  a = a % wrap;
  return mix(mix(hash(a, seed), hash(ivec2(b.x, a.y), seed), f.x),
             mix(hash(ivec2(a.x, b.y), seed), hash(b, seed), f.x), f.y);
}

// Adds finer and finer detail, each layer weaker than the last.
float layers(vec2 uv, ivec2 cells, int count, float fade, int seed) {
  float sum = 0.0;
  float total = 0.0;
  float weight = 1.0;
  for (int i = 0; i < count; i++) {
    sum += weight * noise(uv * vec2(cells), cells, seed + i);
    total += weight;
    weight *= fade;
    cells *= 2;
  }
  return sum / total;
}

void main() {
  vec2 uv = vScreen * 0.5 + 0.5;
  outColor = vec4(
    layers(uv, ivec2(5, 16), 4, 0.6, 10),  // long streaks around the disk
    layers(uv, ivec2(14, 5), 6, 0.62, 30), // smoke threads
    layers(uv, ivec2(7, 3), 4, 0.5, 50),   // slow churning, sideways
    layers(uv, ivec2(7, 3), 4, 0.5, 70));  // slow churning, around
}`;

/**
 * Makes the smoke pattern once at startup, on the GPU.
 *
 * Calculating it for every pixel of every frame would repeat the same work, so this spends 1.4 MB
 * of graphics memory to save time. Nothing is downloaded.
 */
export function createNoise(renderer: WebGLRenderer): Texture {
  const target = new WebGLRenderTarget(SIZE, SIZE, {
    depthBuffer: false,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    minFilter: LinearMipmapLinearFilter,
    magFilter: LinearFilter,
    generateMipmaps: true,
  });
  new FullscreenPass(shader, {}).render(renderer, target);
  renderer.setRenderTarget(null);
  return target.texture;
}
