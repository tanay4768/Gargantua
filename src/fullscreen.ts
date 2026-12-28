import {
  BufferAttribute,
  BufferGeometry,
  GLSL3,
  type IUniform,
  Mesh,
  OrthographicCamera,
  RawShaderMaterial,
  type ShaderMaterialParameters,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';

const vertexShader = `
in vec3 position;
out vec2 vScreen;
void main() {
  vScreen = position.xy;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// Phones calculate with 16 bits unless told otherwise. That breaks the random numbers behind the
// stars and smoke: 65535 does not fit in a 16-bit decimal number, so every result became 0.
const PRECISION = `precision highp float;
precision highp int;
precision highp sampler2D;
`;

// One oversized triangle covers the screen with no seam down the middle.
const geometry = new BufferGeometry();
geometry.setAttribute(
  'position',
  new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
);
const flatCamera = new OrthographicCamera();

/** Runs one shader over every pixel. */
export class FullscreenPass<U extends Record<string, IUniform>> {
  private readonly mesh: Mesh;

  constructor(
    fragmentShader: string,
    readonly uniforms: U,
    options: ShaderMaterialParameters = {},
  ) {
    const material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader,
      fragmentShader: PRECISION + fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
      ...options,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
  }

  render(renderer: WebGLRenderer, target: WebGLRenderTarget | null): void {
    renderer.setRenderTarget(target);
    renderer.render(this.mesh, flatCamera);
  }
}
