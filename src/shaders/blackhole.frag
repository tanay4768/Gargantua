// Draws a non-spinning black hole by following one light ray backwards per pixel.
// The reference for this calculation is src/physics/ray.ts; keep the two in step.
precision highp float;

in vec2 vScreen; // -1 to 1 across the picture
out vec4 outColor;

uniform vec3 uCameraPos; // the hole is at the origin, the disk plane is y = 0
uniform mat3 uCameraBasis; // columns: right, up, backward
uniform vec2 uViewScale; // tangent of half the field of view, horizontal and vertical

const float PI = 3.14159265359;
const float STEP = PI / 12.0; // 15 degrees, chosen by the test in plan.md section 1
const int MAX_STEPS = 72; // three full turns around the hole

float bend(float u) {
  return 1.5 * u * u - u;
}

float hermite(float u0, float w0, float u1, float w1, float t) {
  float t2 = t * t;
  float t3 = t2 * t;
  return (2.0 * t3 - 3.0 * t2 + 1.0) * u0 + (t3 - 2.0 * t2 + t) * STEP * w0 +
         (3.0 * t2 - 2.0 * t3) * u1 + (t3 - t2) * STEP * w1;
}

// Follows u = 1/r by angle around the hole.
// Returns the angle at which the ray leaves for the sky, or -1.0 if it falls in.
float traceRay(float u, float w) {
  for (int i = 0; i < MAX_STEPS; i++) {
    // One RK4 step.
    float a1 = bend(u);
    float w2 = w + a1 * STEP * 0.5;
    float a2 = bend(u + w * STEP * 0.5);
    float w3 = w + a2 * STEP * 0.5;
    float a3 = bend(u + w2 * STEP * 0.5);
    float w4 = w + a3 * STEP;
    float a4 = bend(u + w3 * STEP);
    float nextU = u + STEP / 6.0 * (w + 2.0 * w2 + 2.0 * w3 + w4);
    float nextW = w + STEP / 6.0 * (a1 + 2.0 * a2 + 2.0 * a3 + a4);

    if (nextU >= 1.0) return -1.0;
    if (nextU <= 0.0) {
      float lo = 0.0;
      float hi = 1.0;
      for (int j = 0; j < 12; j++) {
        float mid = 0.5 * (lo + hi);
        if (hermite(u, w, nextU, nextW, mid) > 0.0) lo = mid;
        else hi = mid;
      }
      return (float(i) + 0.5 * (lo + hi)) * STEP;
    }
    u = nextU;
    w = nextW;
  }
  return -1.0;
}

// A gray grid on the sky, one line every 15 degrees, so the bending is easy to see.
float skyGrid(vec3 dir, float pixel) {
  const float SPACING = PI / 12.0;
  float latitude = asin(clamp(dir.y, -1.0, 1.0));
  float longitude = atan(dir.z, dir.x);
  float ringSize = max(cos(latitude), 1e-3);
  float toLatitude = abs(fract(latitude / SPACING - 0.5) - 0.5) * SPACING;
  float toLongitude = abs(fract(longitude / SPACING - 0.5) - 0.5) * SPACING * ringSize;
  float width = 0.0025 + pixel;
  float line = 1.0 - smoothstep(width * 0.5, width * 1.5, min(toLatitude, toLongitude));
  // Where the whole sky is squeezed into a few pixels, fade to an even gray.
  line = mix(line, 0.25, smoothstep(0.1, 0.5, pixel / SPACING));
  float halfOfSky = dir.y > 0.0 ? 0.24 : 0.15; // the upper half is lighter
  return mix(halfOfSky, 0.8, line);
}

void main() {
  vec3 ray = normalize(uCameraBasis * vec3(vScreen * uViewScale, -1.0));

  float r0 = length(uCameraPos);
  vec3 outward = uCameraPos / r0;
  float cosView = -dot(ray, outward);
  vec3 sideways = ray + cosView * outward;
  float sinView = max(length(sideways), 1e-5);
  sideways /= sinView;

  float u0 = 1.0 / r0;
  // sqrt(1 - u0) is the camera correction: space is stretched near the hole.
  float w0 = u0 * sqrt(1.0 - u0) * cosView / sinView;

  float angle = traceRay(u0, w0);
  bool captured = angle < 0.0;
  vec3 skyDir = captured ? ray : cos(angle) * outward + sin(angle) * sideways;
  float pixel = length(fwidth(skyDir)) * 0.5;

  outColor = vec4(vec3(captured ? 0.0 : skyGrid(skyDir, pixel)), 1.0);
}
