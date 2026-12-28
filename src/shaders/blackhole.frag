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

const int MODE_GRID = 0; // bent sky grid only
const int MODE_CHECKER = 1; // grid plus a checkered disk
const int MODE_DISK = 2; // the real disk
const int MODE_RADIUS = 3; // for tests: gray level gives the distance where the disk is hit
const int MODE_STARS = 4; // bent stars without the disk

const float DISK_INNER = 3.0;
const float DISK_OUTER = 12.0;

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
// hitU holds u at the first three disk plane crossings, or 0 where the disk was missed.
float traceRay(float u, float w, float crossing, out vec3 hitU) {
  hitU = vec3(0.0);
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
      float uc = hermite(u, w, nextU, nextW, t);
      if (hit < 3 && uc >= 1.0 / DISK_OUTER && uc <= 1.0 / DISK_INNER) hitU[hit] = uc;
      hit++;
      crossing += PI;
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

// Smooth random values. x wraps every `wrap` cells so the pattern has no seam around the disk.
float noise(vec2 p, int wrap, int seed) {
  ivec2 cell = ivec2(floor(p));
  vec2 f = p - floor(p);
  f = f * f * (3.0 - 2.0 * f);
  int x0 = ((cell.x % wrap) + wrap) % wrap;
  int x1 = (x0 + 1) % wrap;
  return mix(mix(hash(ivec2(x0, cell.y), seed), hash(ivec2(x1, cell.y), seed), f.x),
             mix(hash(ivec2(x0, cell.y + 1), seed), hash(ivec2(x1, cell.y + 1), seed), f.x), f.y);
}

// Long streaks: fine detail across the disk, coarse detail around it.
float streaks(float r, float turn, float pixel, int seed) {
  float sum = 0.0;
  float weight = 0.5;
  float across = 1.6;
  int around = 5;
  for (int i = 0; i < 4; i++) {
    // Detail smaller than a pixel would flicker, so fade it to its average.
    float visible = 1.0 - smoothstep(0.25, 0.8, across * pixel);
    float n = noise(vec2(turn * float(around), r * across), around, seed + i);
    sum += weight * mix(0.5, n, visible);
    weight *= 0.55;
    across *= 2.1;
    around *= 2;
  }
  return sum / 1.0096; // total of the four weights
}

float orbitRate(float r) {
  return sqrt(0.5 / (r * r * r));
}

// Inner gas orbits faster than outer gas, which would wind the pattern ever tighter.
// Two copies that restart at different times are blended, so neither is seen restarting.
float swirl(float r, float azimuth, float pixel) {
  const float LIFE = 90.0;
  float sum = 0.0;
  for (int i = 0; i < 2; i++) {
    float clock = uTime / LIFE + 0.5 * float(i);
    float age = fract(clock);
    float angle = azimuth + orbitRate(r) * (age + 0.35) * LIFE;
    int seed = 17 * i + 5 * (int(floor(clock)) & 1023);
    sum += (1.0 - abs(2.0 * age - 1.0)) * streaks(r, angle / (2.0 * PI), pixel, seed);
  }
  return sum;
}

// Received / emitted light frequency. Same formula as frequencyShift() in ray.ts.
float frequencyShift(float r, float r0, float sweep) {
  return sqrt(1.0 - 1.5 / r) / (sqrt(1.0 - 1.0 / r0) * (1.0 - orbitRate(r) * sweep));
}

// Returns the light in rgb and how much it hides what is behind it in a.
vec4 diskSurface(float r, float azimuth, float pixel, float shift) {
  // Heat of a thin disk: zero at the inner edge, brightest at r = 4.08, fading outward.
  float heat = (1.0 - sqrt(DISK_INNER / r)) / (r * r * r) / 0.0020982;
  float gas = smoothstep(0.25, 0.75, swirl(r, azimuth, pixel));
  float edge = smoothstep(DISK_INNER, DISK_INNER + 0.25, r) *
               (1.0 - smoothstep(DISK_OUTER * 0.6, DISK_OUTER, r));
  float light = heat * mix(0.25, 1.6, gas) * pow(shift, 4.0 * uBeaming);
  float cover = edge * mix(0.45, 0.97, gas);
  // Heat follows temperature to the 4th power. Light from gas coming toward us is also shifted
  // toward blue, exactly as if that gas were hotter.
  float kelvin = uPeakTemperature * pow(max(heat, 1e-4), 0.25) * pow(shift, uBeaming);
  return vec4(glowColor(kelvin) * light * cover, cover);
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
  return starLayer(face, dx, dy, side, 14.0, 0.30, 9.0, focus) +
         starLayer(face, dx, dy, side, 37.0, 0.35, 2.5, focus) +
         starLayer(face, dx, dy, side, 83.0, 0.40, 0.9, focus);
}

struct Ray {
  float angle; // where it leaves for the sky, or -1.0 if it falls in
  float crossing; // angle of the first disk plane crossing
  vec3 hitR; // distance at each of the first three crossings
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

  vec3 hitU;
  ray.angle = traceRay(u0, w0, ray.crossing, hitU);
  ray.hit = greaterThan(hitU, vec3(0.0));
  ray.hitR = 1.0 / max(hitU, 1e-3);
  return ray;
}

float azimuthAt(Ray ray, int i) {
  float a = ray.crossing + float(i) * PI;
  vec3 p = cos(a) * ray.outward + sin(a) * ray.sideways;
  return atan(p.z, p.x);
}

// Adds up the light from each time the ray passes through the disk, nearest first.
// Returns the light in rgb and how much of the sky behind still shows in a.
vec4 diskLight(Ray ray, vec3 pixel) {
  float r0 = length(uCameraPos);
  // Which way the light travels compared with the disk's rotation about the y axis.
  float sweep = -ray.impact * cross(ray.outward, ray.sideways).y;
  vec3 light = vec3(0.0);
  float through = 1.0; // how much of what lies behind is still visible
  for (int i = 0; i < 3; i++) {
    if (!ray.hit[i]) continue;
    float r = ray.hitR[i];
    // Every half turn makes the ring about 23 times thinner. Past a full turn it is far thinner
    // than a pixel and would show up as scattered dots, so fade it out.
    float turned = ray.crossing + float(i) * PI;
    float visible = 1.0 - smoothstep(2.15 * PI, 2.5 * PI, turned);
    vec4 surface = diskSurface(r, azimuthAt(ray, i), pixel[i], frequencyShift(r, r0, sweep));
    surface *= visible;
    light += through * surface.rgb;
    through *= 1.0 - surface.a;
  }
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
    bool nearRing = abs(ray.impact - 2.61) < 0.05 + impactPixel;
    if (nearRing) {
      vec4 sum = vec4(0.0);
      // Across the ring the picture changes fast; along it, hardly at all. So put all nine
      // samples in a line across it.
      vec2 slope = vec2(dFdx(ray.impact), dFdy(ray.impact));
      slope /= max(length(slope), 1e-9);
      vec2 across = slope.x * dx + slope.y * dy;
      for (int i = 0; i < 9; i++) {
        sum += diskLight(followRay(vScreen + across * (float(i) - 4.0) / 9.0), pixel);
      }
      sum /= 9.0;
      color = sum.rgb + sum.a * starlight;
    } else {
      vec4 disk = diskLight(ray, pixel);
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
