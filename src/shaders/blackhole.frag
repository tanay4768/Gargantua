// Draws a non-spinning black hole by following one light ray backwards per pixel.
// The reference for this calculation is src/physics/ray.ts; keep the two in step.
precision highp float;

in vec2 vScreen; // -1 to 1 across the picture
out vec4 outColor;

uniform vec3 uCameraPos; // the hole is at the origin, the disk plane is y = 0
uniform mat3 uCameraBasis; // columns: right, up, backward
uniform vec2 uViewScale; // tangent of half the field of view, horizontal and vertical
uniform int uMode;
uniform float uTime; // in units of light crossing one horizon radius
uniform float uBeaming; // 0 = film look, 1 = full physics
uniform float uPeakTemperature; // hottest part of the disk, in kelvin
uniform float uSmoke; // 0 = tidy disk, 1 = torn into smoke toward the outer edge
uniform sampler2D uNoise; // made by src/noise.ts
uniform vec4 uBodies[2]; // planets: position and radius

const int MODE_GRID = 0; // bent sky grid only
const int MODE_CHECKER = 1; // grid plus a checkered disk
const int MODE_DISK = 2; // the real disk
const int MODE_RADIUS = 3; // for tests: gray level gives the distance where the disk is hit
const int MODE_STARS = 4; // bent stars without the disk

const float DISK_INNER = 3.0;
const float DISK_OUTER = 12.0;
const float SMOKE_OUTER = 14.5;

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

// How fast u changes with angle, between two steps.
float hermiteSlope(float u0, float w0, float u1, float w1, float t) {
  float t2 = t * t;
  return (6.0 * t2 - 6.0 * t) * (u0 - u1) / STEP + (3.0 * t2 - 4.0 * t + 1.0) * w0 +
         (3.0 * t2 - 2.0 * t) * w1;
}

// Follows u = 1/r by angle around the hole.
// Returns the angle at which the ray leaves for the sky, or -1.0 if it falls in.
// crossU and crossW hold u and its slope at the first three disk plane crossings, bodyU and bodyW
// at the angles where the ray passes each planet. They are 0 where the ray never gets that far.
float traceRay(float u, float w, float crossing, vec2 bodyAngle, out vec3 crossU, out vec3 crossW,
               out vec2 bodyU, out vec2 bodyW) {
  crossU = vec3(0.0);
  crossW = vec3(0.0);
  bodyU = vec2(0.0);
  bodyW = vec2(0.0);
  int hit = 0;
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

    float t = crossing / STEP - float(i);
    if (t <= 1.0) {
      if (hit < 3) {
        crossU[hit] = hermite(u, w, nextU, nextW, t);
        crossW[hit] = hermiteSlope(u, w, nextU, nextW, t);
      }
      hit++;
      crossing += PI;
    }
    // Almost no ray comes near a planet, so check both at once.
    vec2 tb = bodyAngle / STEP - float(i);
    if (tb.x >= 0.0 && tb.x < 1.0) {
      bodyU.x = hermite(u, w, nextU, nextW, tb.x);
      bodyW.x = hermiteSlope(u, w, nextU, nextW, tb.x);
    }
    if (tb.y >= 0.0 && tb.y < 1.0) {
      bodyU.y = hermite(u, w, nextU, nextW, tb.y);
      bodyW.y = hermiteSlope(u, w, nextU, nextW, tb.y);
    }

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

// --- Color --------------------------------------------------------------

// Screen color of something glowing at this temperature, always at the same brightness.
// Calculated from Planck's law and the standard model of human color vision.
vec3 glowColor(float kelvin) {
  float x = 10000.0 / clamp(kelvin, 1500.0, 20000.0);
  if (x > 4.0) return mix(vec3(2.040, 0.778, 0.138), vec3(3.156, 0.460, 0.0), (x - 4.0) / 2.667);
  if (x > 2.857) return mix(vec3(1.551, 0.896, 0.404), vec3(2.040, 0.778, 0.138), (x - 2.857) / 1.143);
  if (x > 2.222) return mix(vec3(1.293, 0.948, 0.651), vec3(1.551, 0.896, 0.404), (x - 2.222) / 0.635);
  if (x > 1.538) return mix(vec3(1.040, 0.985, 1.033), vec3(1.293, 0.948, 0.651), (x - 1.538) / 0.684);
  if (x > 1.0) return mix(vec3(0.872, 0.995, 1.429), vec3(1.040, 0.985, 1.033), (x - 1.0) / 0.538);
  return mix(vec3(0.750, 0.989, 1.842), vec3(0.872, 0.995, 1.429), (x - 0.5) / 0.5);
}

// --- Disk ---------------------------------------------------------------

float hash(ivec2 cell, int seed) {
  // Whole-number arithmetic gives the same pattern on every GPU.
  uint h = uint(cell.x) * 374761393u + uint(cell.y) * 668265263u + uint(seed) * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return float((h ^ (h >> 16)) & 0xffffu) / 65535.0;
}

float orbitRate(float r) {
  return sqrt(0.5 / (r * r * r));
}

// How much gas there is, from 0 to 1. `height` is the height above the disk plane divided by r.
float gasAt(float r, float azimuth, float height, float lod) {
  float ragged = uSmoke * smoothstep(5.0, 13.0, r); // calm inside, turbulent outside
  float turn = azimuth / (2.0 * PI);

  // Turbulence: push the pattern around by a second, slowly changing pattern.
  vec2 churn = textureLod(uNoise, vec2(turn * 2.0 + uTime * 0.0009 + height * 1.5,
                                       r * 0.07 - uTime * 0.0014), max(lod - 1.0, 0.0)).ba - 0.5;
  float across = (r + ragged * churn.x * 7.0 + height * r * 1.5) * 0.1;
  turn += ragged * churn.y * 0.16;

  // Inner gas orbits faster than outer gas, which would wind the pattern ever tighter.
  // Two copies that restart at different times are blended, so neither is seen restarting.
  const float LIFE = 90.0;
  float sum = 0.0;
  for (int i = 0; i < 2; i++) {
    float clock = uTime / LIFE + 0.5 * float(i);
    float age = fract(clock);
    float moved = orbitRate(r) * (age + 0.35) * LIFE / (2.0 * PI);
    vec2 at = vec2(turn + moved, across) + vec2(0.37, 0.43) * float(i) + 0.137 * floor(clock);
    vec4 t = textureLod(uNoise, at, lod);
    sum += (1.0 - abs(2.0 * age - 1.0)) * mix(t.r, t.g, 0.75 * ragged);
  }
  float amount = (sum - 0.27) / 0.46;

  // Farther out, only the densest threads survive.
  float cutoff = mix(0.0, 0.95, smoothstep(4.5, 13.5, r)) * uSmoke;
  float gas = smoothstep(cutoff, cutoff + 0.6, amount + 0.08);
  float tidyEdge = 1.0 - smoothstep(DISK_OUTER * 0.6, DISK_OUTER, r);
  float smokyEdge = 1.0 - smoothstep(12.0, SMOKE_OUTER, r);
  return gas * smoothstep(DISK_INNER, DISK_INNER + 0.3, r) * mix(tidyEdge, smokyEdge, uSmoke);
}

// Received / emitted light frequency. Same formula as frequencyShift() in ray.ts.
float frequencyShift(float r, float r0, float sweep) {
  return sqrt(1.0 - 1.5 / r) / (sqrt(1.0 - 1.0 / r0) * (1.0 - orbitRate(r) * sweep));
}

// Light given off by gas at this distance.
vec3 gasLight(float r, float gas, float shift) {
  // Heat of a thin disk: zero at the inner edge, brightest at r = 4.08, fading outward.
  float heat = (1.0 - sqrt(DISK_INNER / r)) / (r * r * r) / 0.0020982;
  // Heat follows temperature to the 4th power. Light from gas coming toward us is also shifted
  // toward blue, exactly as if that gas were hotter.
  float kelvin = uPeakTemperature * pow(max(heat, 1e-4), 0.25) * pow(shift, uBeaming);
  return glowColor(kelvin) * heat * mix(0.10, 1.7, gas * gas) * pow(shift, 4.0 * uBeaming);
}

// Plain squares for checking the shape. The underside of the disk is darker.
float checker(float r, float azimuth, bool fromAbove) {
  float ring = floor((r - DISK_INNER) / 1.5);
  float wedge = floor(azimuth / (PI / 12.0));
  float square = mod(ring + wedge, 2.0);
  return fromAbove ? mix(0.55, 0.95, square) : mix(0.2, 0.42, square);
}

// --- Stars --------------------------------------------------------------

// One layer of stars: the sky is a cube, each face is cut into cells, and a cell may hold one star.
// `face` is the position on the cube face; dx and dy are how it changes from pixel to pixel.
vec3 starLayer(vec2 face, vec2 dx, vec2 dy, int side, float cells, float chance, float strength,
                float focus) {
  vec2 p = (face * 0.5 + 0.5) * cells;
  dx *= 0.5 * cells;
  dy *= 0.5 * cells;
  ivec2 cell = ivec2(floor(p));
  int seed = 101 * side + int(cells);

  // Where a pixel covers a good part of a cell, single stars cannot be drawn: use their average.
  // Bending cannot add light to an evenly lit sky, so this must equal the light of the unbent
  // stars: 0.52 is the mean brightness (0.06 + 1/8) times the area of one spot (0.9 * PI pixels).
  float area = dx.x * dy.y - dx.y * dy.x;
  vec3 average = vec3(0.52 * strength * chance * abs(area) * focus);
  float coverage = max(length(dx), length(dy));
  float single = 1.0 - smoothstep(0.10, 0.20, coverage);
  if (single <= 0.0 || hash(cell, seed) > chance) return average * (1.0 - single);

  // Stars keep away from cell edges so their light never crosses into the next cell.
  vec2 star = vec2(cell) + 0.3 + 0.4 * vec2(hash(cell, seed + 1), hash(cell, seed + 2));
  // Undo the bending to get the distance to the star in screen pixels. This keeps it round.
  vec2 d = star - p;
  if (abs(area) < 1e-12) return vec3(0.0);
  vec2 onScreen = vec2(d.x * dy.y - d.y * dy.x, d.y * dx.x - d.x * dx.y) / area;
  float spot = exp(-dot(onScreen, onScreen) / 0.9);

  // A few bright stars and many faint ones.
  float brightness = strength * (0.06 + pow(hash(cell, seed + 3), 7.0));
  // Limit the focus so one star near the ring cannot outshine the whole picture.
  vec3 color = glowColor(mix(3000.0, 12000.0, hash(cell, seed + 4)));
  return mix(average, color * brightness * spot * min(focus, 12.0), single);
}

// Takes the sky direction, how it changes per pixel, and how much gravity focuses the light.
vec3 stars(vec3 dir, vec3 ddx, vec3 ddy, float focus) {
  vec3 size = abs(dir);
  int axis = size.x > size.y ? (size.x > size.z ? 0 : 2) : (size.y > size.z ? 1 : 2);
  float depth = dir[axis];
  int side = axis * 2 + (depth > 0.0 ? 1 : 0);
  int a = (axis + 1) % 3;
  int b = (axis + 2) % 3;
  vec2 face = vec2(dir[a], dir[b]) / depth;
  vec2 dx = (vec2(ddx[a], ddx[b]) - face * ddx[axis]) / depth;
  vec2 dy = (vec2(ddy[a], ddy[b]) - face * ddy[axis]) / depth;
  return starLayer(face, dx, dy, side, 14.0, 0.30, 4.0, focus) +
         starLayer(face, dx, dy, side, 37.0, 0.35, 1.1, focus) +
         starLayer(face, dx, dy, side, 83.0, 0.40, 0.4, focus);
}

struct Ray {
  float angle; // where it leaves for the sky, or -1.0 if it falls in
  float crossing; // angle of the first disk plane crossing
  vec3 crossU; // 1/r and its slope at each of the first three crossings
  vec3 crossW;
  vec3 hitR; // distance at each of those crossings
  vec2 bodyAngle; // where the ray passes each planet, or -1.0 if it cannot touch it
  vec2 bodyU;
  vec2 bodyW;
  bvec3 hit;
  vec3 outward; // from the hole to the camera
  vec3 sideways; // with `outward`, spans the flat plane the ray stays in
  float impact; // how far off-center the ray is aimed, as seen from far away
  vec3 direction;
};

Ray followRay(vec2 screen) {
  Ray ray;
  ray.direction = normalize(uCameraBasis * vec3(screen * uViewScale, -1.0));

  float r0 = length(uCameraPos);
  ray.outward = uCameraPos / r0;
  float cosView = -dot(ray.direction, ray.outward);
  ray.sideways = ray.direction + cosView * ray.outward;
  float sinView = max(length(ray.sideways), 1e-5);
  ray.sideways /= sinView;

  float u0 = 1.0 / r0;
  // sqrt(1 - u0) is the camera correction: space is stretched near the hole.
  float w0 = u0 * sqrt(1.0 - u0) * cosView / sinView;
  ray.impact = 1.0 / sqrt(w0 * w0 + u0 * u0 * (1.0 - u0));

  // The ray's plane cuts the disk plane at this angle, and again every half turn.
  ray.crossing = atan(-ray.outward.y, ray.sideways.y);
  if (ray.crossing <= 0.0) ray.crossing += PI;

  // A planet can only be hit if it touches the flat plane this ray stays in.
  vec3 side = cross(ray.outward, ray.sideways);
  ray.bodyAngle = vec2(-1.0);
  for (int k = 0; k < 2; k++) {
    vec4 body = uBodies[k];
    if (uMode != MODE_DISK || abs(dot(body.xyz, side)) > body.w) continue;
    float a = atan(dot(body.xyz, ray.sideways), dot(body.xyz, ray.outward));
    ray.bodyAngle[k] = a < 0.0 ? a + 2.0 * PI : a;
  }

  ray.angle = traceRay(u0, w0, ray.crossing, ray.bodyAngle, ray.crossU, ray.crossW, ray.bodyU,
                       ray.bodyW);
  ray.hit = bvec3(ivec3(greaterThanEqual(ray.crossU, vec3(1.0 / DISK_OUTER))) *
                  ivec3(lessThanEqual(ray.crossU, vec3(1.0 / DISK_INNER))));
  ray.hitR = 1.0 / clamp(ray.crossU, 1e-2, 1.0);
  return ray;
}

float azimuthAt(Ray ray, int i) {
  float a = ray.crossing + float(i) * PI;
  vec3 p = cos(a) * ray.outward + sin(a) * ray.sideways;
  return atan(p.z, p.x);
}

// Color of a planet in rgb and how much of the pixel it covers in a.
vec4 bodySurface(Ray ray, int k, float pixelAngle) {
  float u = ray.bodyU[k];
  if (ray.bodyAngle[k] < 0.0 || u <= 0.0 || u >= 1.0) return vec4(0.0);
  vec4 body = uBodies[k];
  float a = ray.bodyAngle[k];
  vec3 away = cos(a) * ray.outward + sin(a) * ray.sideways;
  vec3 around = cos(a) * ray.sideways - sin(a) * ray.outward;
  // Close to the planet the ray is almost straight, so use an ordinary line and sphere.
  vec3 along = normalize(around * u - away * ray.bodyW[k]);
  vec3 from = away / u - body.xyz;
  float nearest = dot(from, along);
  float miss = sqrt(max(dot(from, from) - nearest * nearest, 0.0));
  float toCamera = length(uCameraPos - body.xyz);
  float edge = 1.5 * pixelAngle * toCamera;
  float cover = 1.0 - smoothstep(body.w - edge, body.w, miss);
  cover *= smoothstep(1.5 * body.w, 4.0 * body.w, toCamera); // never fly through solid rock
  // The second image, bent around the far side of the hole, is thinner than a pixel.
  cover *= 1.0 - smoothstep(1.05 * PI, 1.2 * PI, a);
  if (cover <= 0.0) return vec4(0.0);

  vec3 normal = normalize(from - along * (nearest + sqrt(max(body.w * body.w - miss * miss, 0.0))));
  vec2 map = vec2(atan(normal.z, normal.x) / (2.0 * PI) + 0.3 * float(k), normal.y * 0.35);
  vec4 rough = textureLod(uNoise, map, log2(max(edge / body.w * 60.0, 1.0)));
  vec3 rock = k == 0 ? mix(vec3(0.10, 0.13, 0.17), vec3(0.42, 0.40, 0.38), smoothstep(0.35, 0.65, rough.g))
                     : mix(vec3(0.12, 0.10, 0.09), vec3(0.34, 0.29, 0.25), rough.g);
  // The glowing disk is the only sun here. It is wide, so the shadow edge is soft.
  float lit = smoothstep(-0.25, 1.0, dot(normal, -normalize(body.xyz)));
  return vec4(rock * glowColor(uPeakTemperature) * (0.9 * lit * lit + 0.01), cover);
}

// Adds up the light of the glowing gas and the planets along the ray, nearest first.
// Returns the light in rgb and how much of the sky behind still shows in a.
vec4 diskLight(Ray ray, vec3 pixel, float pixelAngle) {
  float r0 = length(uCameraPos);
  // Which way the light travels compared with the disk's rotation about the y axis.
  float sweep = -ray.impact * cross(ray.outward, ray.sideways).y;
  // How steeply the ray's plane is tilted against the disk plane: 1 is upright, 0 is flat.
  float tilt = max(length(vec2(ray.outward.y, ray.sideways.y)), 1e-3);

  vec4 body0 = bodySurface(ray, 0, pixelAngle);
  vec4 body1 = bodySurface(ray, 1, pixelAngle);
  vec3 light = vec3(0.0);
  float through = 1.0; // how much of what lies behind is still visible
  // Start the samples at a slightly different depth in each pixel, so layers blend into smoke.
  float shuffle = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;

  for (int i = 0; i < 3; i++) {
    float uc = ray.crossU[i];
    if (uc <= 0.8 / SMOKE_OUTER || uc >= 1.0) continue; // passes well outside the smoke
    float center = ray.crossing + float(i) * PI;
    // Every half turn makes the ring about 23 times thinner. Past a full turn it is far thinner
    // than a pixel and would show up as scattered dots, so fade it out.
    float visible = 1.0 - smoothstep(2.05 * PI, 2.3 * PI, center);
    if (visible <= 0.0) continue;

    // The disk is a thin wedge, thicker outside. Take samples across it.
    float thickness = mix(0.007, 0.022, smoothstep(4.0, 13.0, ray.hitR[i]));
    float reach = min(asin(min(2.2 * thickness / tilt, 0.95)), 0.6);
    int count = i == 0 ? 6 : (i == 1 ? 4 : 2);
    float spacing = 2.0 / float(count);

    // The ray's own equation gives u around the crossing, so nothing is traced twice.
    float wc = ray.crossW[i];
    float c2 = bend(uc);
    float c3 = (3.0 * uc - 1.0) * wc;
    float c4 = (3.0 * uc - 1.0) * c2 + 3.0 * wc * wc;

    // Detail finer than the distance between samples would show as ripples, so blur it away.
    float gap = reach * spacing * abs(wc) / (uc * uc);
    float lod = max(log2(max(max(pixel[i], 0.22 * gap), 1e-4) * 51.2), 0.0);

    for (int j = 0; j < count; j++) {
      // Bunch the samples toward the middle of the disk, where the gas is densest.
      float t = (float(j) + 0.5 + 0.12 * shuffle) * spacing - 1.0;
      float d = reach * t * (0.4 + 0.6 * abs(t));
      float step = reach * spacing * (0.4 + 1.2 * abs(t));
      float a = center + d;
      float u = uc + d * (wc + d * (c2 / 2.0 + d * (c3 / 6.0 + d * c4 / 24.0)));
      if (a < 0.01 || u <= 1.0 / SMOKE_OUTER || u >= 1.0 / DISK_INNER) continue;
      if (ray.bodyAngle.x < a) {
        light += through * body0.a * body0.rgb;
        through *= 1.0 - body0.a;
        body0.a = 0.0;
      }
      if (ray.bodyAngle.y < a) {
        light += through * body1.a * body1.rgb;
        through *= 1.0 - body1.a;
        body1.a = 0.0;
      }
      float r = 1.0 / u;
      vec3 p = cos(a) * ray.outward + sin(a) * ray.sideways;
      float gas = gasAt(r, atan(p.z, p.x), p.y, lod);
      if (gas <= 0.0) continue;
      float layer = p.y / thickness;
      float depth = exp(-0.5 * layer * layer) / (2.507 * thickness);
      float slope = (wc + d * (c2 + d * c3 / 2.0)) / u;
      float path = step * sqrt(1.0 + slope * slope);
      float cover = visible * (1.0 - exp(-mix(2.6, 1.3, smoothstep(6.0, 14.0, r)) * gas * depth * path));
      light += through * cover * gasLight(r, gas, frequencyShift(r, r0, sweep));
      through *= 1.0 - cover;
    }
  }
  light += through * body0.a * body0.rgb;
  through *= 1.0 - body0.a;
  light += through * body1.a * body1.rgb;
  through *= 1.0 - body1.a;
  return vec4(light, through);
}

vec3 skyDirection(Ray ray) {
  if (ray.angle < 0.0) return ray.direction;
  return cos(ray.angle) * ray.outward + sin(ray.angle) * ray.sideways;
}

// The bent sky, with a checkered disk in front in MODE_CHECKER.
float shapeView(Ray ray) {
  bool captured = ray.angle < 0.0;
  vec3 sky = skyDirection(ray);
  float pixel = length(fwidth(sky)) * 0.5;
  float shade = captured ? 0.0 : skyGrid(sky, pixel);
  if (uMode == MODE_CHECKER) {
    for (int i = 2; i >= 0; i--) {
      bool fromAbove = (ray.outward.y > 0.0) == (i % 2 == 0);
      if (ray.hit[i]) shade = checker(ray.hitR[i], azimuthAt(ray, i), fromAbove);
    }
  }
  return shade;
}

// For tests: the first distance at which the disk is hit, as a gray level. Black means no hit.
float radiusView(Ray ray) {
  for (int i = 0; i < 3; i++) {
    if (ray.hit[i]) return (ray.hitR[i] - DISK_INNER) / (DISK_OUTER - DISK_INNER) * 0.9 + 0.1;
  }
  return 0.0;
}

void main() {
  Ray ray = followRay(vScreen);
  vec3 pixel = fwidth(ray.hitR);
  vec2 dx = dFdx(vScreen);
  vec2 dy = dFdy(vScreen);
  float impactPixel = fwidth(ray.impact);
  float pixelAngle = length(dFdy(ray.direction));

  // Gravity spreads or squeezes the patch of sky behind each pixel. A star's light is focused
  // by the ratio of the unbent patch to the bent one.
  vec3 sky = skyDirection(ray);
  vec3 skyDx = dFdx(sky);
  vec3 skyDy = dFdy(sky);
  float unbentPatch = length(cross(dFdx(ray.direction), dFdy(ray.direction)));
  float focus = unbentPatch / max(length(cross(skyDx, skyDy)), 1e-12);
  vec3 starlight = vec3(0.0);
  if (ray.angle >= 0.0 && (uMode == MODE_DISK || uMode == MODE_STARS)) {
    starlight = stars(sky, skyDx, skyDy, focus);
  }

  // The disk and stars leave here as raw light; src/post.ts adds the glow and develops the picture.
  // The test views are finished gray levels.
  vec3 color;
  if (uMode == MODE_DISK) {
    // The innermost ring is thinner than a pixel, so take more samples there and only there.
    // Close up, the ring is many pixels wide and does not need them.
    bool nearRing = impactPixel > 0.006 && abs(ray.impact - 2.61) < 0.05 + impactPixel;
    if (nearRing) {
      vec4 sum = vec4(0.0);
      // Across the ring the picture changes fast; along it, hardly at all. So put all nine
      // samples in a line across it.
      vec2 slope = vec2(dFdx(ray.impact), dFdy(ray.impact));
      slope /= max(length(slope), 1e-9);
      vec2 across = slope.x * dx + slope.y * dy;
      for (int i = 0; i < 9; i++) {
        sum += diskLight(followRay(vScreen + across * (float(i) - 4.0) / 9.0), pixel, pixelAngle);
      }
      sum /= 9.0;
      color = sum.rgb + sum.a * starlight;
    } else {
      vec4 disk = diskLight(ray, pixel, pixelAngle);
      color = disk.rgb + disk.a * starlight;
    }
  } else if (uMode == MODE_STARS) {
    color = starlight;
  } else if (uMode == MODE_RADIUS) {
    color = vec3(radiusView(ray));
  } else {
    color = vec3(shapeView(ray));
  }
  outColor = vec4(color, 1.0);
}
