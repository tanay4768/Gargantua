import {
  BufferAttribute,
  BufferGeometry,
  GLSL3,
  Matrix3,
  Mesh,
  type PerspectiveCamera,
  OrthographicCamera,
  RawShaderMaterial,
  Vector2,
  Vector3,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import fragmentShader from './shaders/blackhole.frag?raw';

const vertexShader = `
in vec3 position;
out vec2 vScreen;
void main() {
  vScreen = position.xy;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** The black hole picture: one shader that covers the whole screen. */
export class BlackHole {
  private readonly material = new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uCameraPos: { value: new Vector3() },
      uCameraBasis: { value: new Matrix3() },
      uViewScale: { value: new Vector2() },
    },
  });
  private readonly triangle: Mesh;
  private readonly flatCamera = new OrthographicCamera();

  constructor() {
    // One oversized triangle covers the screen with no seam down the middle.
    const geometry = new BufferGeometry();
    const corners = new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]);
    geometry.setAttribute('position', new BufferAttribute(corners, 3));
    this.triangle = new Mesh(geometry, this.material);
    this.triangle.frustumCulled = false;
  }

  render(
    renderer: WebGLRenderer,
    camera: PerspectiveCamera,
    target: WebGLRenderTarget | null = null,
  ): void {
    camera.updateMatrixWorld();
    const { uCameraPos, uCameraBasis, uViewScale } = this.material.uniforms;
    uCameraPos!.value.setFromMatrixPosition(camera.matrixWorld);
    uCameraBasis!.value.setFromMatrix4(camera.matrixWorld);
    const vertical = Math.tan((camera.fov * Math.PI) / 360);
    uViewScale!.value.set(vertical * camera.aspect, vertical);
    renderer.setRenderTarget(target);
    renderer.render(this.triangle, this.flatCamera);
    renderer.setRenderTarget(null);
  }
}
