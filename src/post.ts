import {
  AdditiveBlending,
  HalfFloatType,
  LinearFilter,
  type PerspectiveCamera,
  type Texture,
  Vector2,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import type { BlackHole } from './blackhole';
import { FullscreenPass } from './fullscreen';

/** Each level is half the size of the one before, so its blur reaches twice as far. */
const LEVELS = 7;
/**
 * Most pixels in the first glow level: half of 1080p per side. On larger screens this saves time
 * and keeps the glow as wide, compared with the picture, as it is at 1080p.
 */
const GLOW_PIXELS = 960 * 540;
/** Sum of all level weights: 1 + 1.25 + 1.25^2 + ... Dividing by it means glow adds no light. */
const GLOW_TOTAL = (1.25 ** LEVELS - 1) / 0.25;

const header = `
precision highp float;
in vec2 vScreen;
out vec4 outColor;
uniform sampler2D uImage;
uniform vec2 uTexel; // size of one pixel of uImage
`;

// Averages neighbours while halving the size, so thin bright lines do not flicker.
const shrinkShader = `${header}
void main() {
  vec2 uv = vScreen * 0.5 + 0.5;
  vec3 sum = texture(uImage, uv).rgb * 4.0;
  sum += texture(uImage, uv + uTexel * vec2(-1.0, -1.0)).rgb;
  sum += texture(uImage, uv + uTexel * vec2( 1.0, -1.0)).rgb;
  sum += texture(uImage, uv + uTexel * vec2(-1.0,  1.0)).rgb;
  sum += texture(uImage, uv + uTexel * vec2( 1.0,  1.0)).rgb;
  outColor = vec4(sum / 8.0, 1.0);
}`;

// Smooths while doubling the size.
const growShader = `${header}
void main() {
  vec2 uv = vScreen * 0.5 + 0.5;
  vec3 sum = vec3(0.0);
  sum += texture(uImage, uv + uTexel * vec2(-1.0,  0.0)).rgb;
  sum += texture(uImage, uv + uTexel * vec2( 1.0,  0.0)).rgb;
  sum += texture(uImage, uv + uTexel * vec2( 0.0, -1.0)).rgb;
  sum += texture(uImage, uv + uTexel * vec2( 0.0,  1.0)).rgb;
  sum += texture(uImage, uv + uTexel * vec2(-0.5, -0.5)).rgb * 2.0;
  sum += texture(uImage, uv + uTexel * vec2( 0.5, -0.5)).rgb * 2.0;
  sum += texture(uImage, uv + uTexel * vec2(-0.5,  0.5)).rgb * 2.0;
  sum += texture(uImage, uv + uTexel * vec2( 0.5,  0.5)).rgb * 2.0;
  // Slightly favour the widest blurs: the film's lens washes light across the whole frame.
  outColor = vec4(sum / 12.0 * 1.25, 1.0);
}`;

const developShader = `${header}
uniform sampler2D uGlowImage;
uniform float uGlow;
uniform float uExposure;

// Film response: keeps detail in very bright areas instead of clipping them to flat white.
// Curve fitted by Krzysztof Narkowicz to the ACES film standard.
vec3 film(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 uv = vScreen * 0.5 + 0.5;
  // A lens scatters a share of all the light, so what glows is taken from the sharp picture.
  vec3 light = mix(texture(uImage, uv).rgb, texture(uGlowImage, uv).rgb / ${GLOW_TOTAL.toFixed(4)}, uGlow);
  // Lenses are slightly darker toward the corners.
  light *= 1.0 - 0.22 * smoothstep(0.6, 2.0, dot(vScreen, vScreen));
  // Film stock tint: slightly less green gives the pinkish white of the reference pictures.
  light *= vec3(1.03, 0.94, 1.02);
  vec3 color = pow(film(light * uExposure), vec3(1.0 / 2.2));
  // A trace of noise hides the steps between dark shades in the glow.
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  outColor = vec4(color + (noise - 0.5) / 255.0, 1.0);
}`;

/** Turns raw light into the finished picture: lens glow, exposure and film response. */
export class Picture {
  /** Share of the light that the lens scatters, from 0 to 1. */
  glow = 0.33;
  exposure = 1.95;

  private readonly size = new Vector2();
  private readonly scene = lightTarget();
  private readonly levels = Array.from({ length: LEVELS }, lightTarget);
  private readonly shrink = new FullscreenPass(shrinkShader, imageUniforms());
  private readonly grow = new FullscreenPass(growShader, imageUniforms(), {
    blending: AdditiveBlending,
    transparent: true,
  });
  private readonly develop = new FullscreenPass(developShader, {
    ...imageUniforms(),
    uGlowImage: { value: null as Texture | null },
    uGlow: { value: 0 },
    uExposure: { value: 0 },
  });

  constructor(private readonly hole: BlackHole) {}

  /**
   * @param scale share of the full resolution to draw the scene at. Only sharpness depends on it:
   * the glow is sized from the full resolution, so its width on screen never changes.
   */
  setSize(width: number, height: number, scale = 1): void {
    this.scene.setSize(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
    if (this.size.x === width && this.size.y === height) return;
    this.size.set(width, height);
    const first = Math.max(2, Math.sqrt((width * height) / GLOW_PIXELS));
    this.levels.forEach((level, i) => {
      const shrunk = first * 2 ** i;
      level.setSize(Math.max(1, width / shrunk) | 0, Math.max(1, height / shrunk) | 0);
    });
  }

  render(
    renderer: WebGLRenderer,
    camera: PerspectiveCamera,
    target: WebGLRenderTarget | null = null,
  ): void {
    const { hole, scene, levels } = this;
    if (hole.mode !== 'disk' && hole.mode !== 'stars') {
      hole.render(renderer, camera, target);
      renderer.setRenderTarget(null);
      return;
    }
    hole.render(renderer, camera, scene);

    let source = scene;
    for (const level of levels) {
      this.blur(this.shrink, renderer, source, level);
      source = level;
    }
    // Add each blurrier level back on top of the sharper one before it.
    renderer.autoClear = false;
    for (let i = LEVELS - 1; i > 0; i--) {
      this.blur(this.grow, renderer, levels[i]!, levels[i - 1]!);
    }
    renderer.autoClear = true;

    const u = this.develop.uniforms;
    u.uImage.value = scene.texture;
    u.uGlowImage.value = levels[0]!.texture;
    u.uGlow.value = this.glow;
    u.uExposure.value = this.exposure;
    this.develop.render(renderer, target);
    renderer.setRenderTarget(null);
  }

  dispose(): void {
    this.scene.dispose();
    for (const level of this.levels) level.dispose();
  }

  private blur(
    pass: typeof this.shrink,
    renderer: WebGLRenderer,
    from: WebGLRenderTarget,
    to: WebGLRenderTarget,
  ): void {
    pass.uniforms.uImage.value = from.texture;
    pass.uniforms.uTexel.value.set(1 / from.width, 1 / from.height);
    pass.render(renderer, to);
  }
}

function imageUniforms() {
  return { uImage: { value: null as Texture | null }, uTexel: { value: new Vector2() } };
}

/** Holds light brighter than a screen can show, which the glow needs. */
function lightTarget(): WebGLRenderTarget {
  return new WebGLRenderTarget(1, 1, {
    type: HalfFloatType,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
  });
}
