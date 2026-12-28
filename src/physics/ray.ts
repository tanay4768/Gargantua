/**
 * Reference light-ray calculation for a non-spinning black hole.
 *
 * This runs on the CPU in double precision and is the "truth" the shader is checked against.
 * Distances are in units of the event horizon radius, so the horizon is at r = 1.
 *
 * A ray stays in one flat plane, so we follow u = 1/r as a function of phi, the angle
 * travelled around the hole: u'' = 1.5 u^2 - u.
 */

/** How far off-center a distant ray can be aimed before it escapes: 3 * sqrt(3) / 2. */
export const SHADOW_IMPACT = (3 * Math.sqrt(3)) / 2;

export const DISK_INNER = 3;
export const DISK_OUTER = 12;

/** Rays this close to the shadow edge can circle several times; after this we call them captured. */
const MAX_ANGLE = 6 * Math.PI;

export interface RayResult {
  captured: boolean;
  /** Angle around the hole at which the ray leaves for the sky. NaN if captured. */
  escapeAngle: number;
  /** Distances at which the ray crosses the disk, nearest along the ray first. */
  diskHits: number[];
}

/** Exact half-angle of the shadow for a camera hovering at distance r0 (r0 > 1.5). */
export function shadowAngle(r0: number): number {
  return Math.asin((SHADOW_IMPACT / r0) * Math.sqrt(1 - 1 / r0));
}

/**
 * Angle around the hole at which a ray first crosses the disk plane.
 * It crosses again every half turn after that.
 *
 * @param elevation camera height above the disk plane, in radians
 * @param roll direction of the ray around the screen center: 0 is up, pi/2 is sideways
 */
export function diskAngle(elevation: number, roll: number): number {
  const angle = Math.atan2(-Math.sin(elevation), Math.cos(roll) * Math.cos(elevation));
  return angle <= 0 ? angle + Math.PI : angle;
}

/** Curve through two points with known slopes, for reading values between steps. */
function hermite(u0: number, w0: number, u1: number, w1: number, h: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * u0 +
    (t3 - 2 * t2 + t) * h * w0 +
    (3 * t2 - 2 * t3) * u1 +
    (t3 - t2) * h * w1
  );
}

const bend = (u: number): number => 1.5 * u * u - u;

/**
 * Follows one ray backwards from the camera.
 *
 * @param r0 camera distance
 * @param view angle between the ray and the direction to the hole, as the camera sees it
 * @param firstCrossing from diskAngle(), or Infinity for no disk
 * @param h step size in radians
 */
export function traceRay(
  r0: number,
  view: number,
  firstCrossing: number,
  h = Math.PI / 600,
): RayResult {
  let u = 1 / r0;
  // sqrt(1 - u) is the camera correction: space is stretched near the hole.
  let w = (u * Math.sqrt(1 - u)) / Math.tan(view);
  let crossing = firstCrossing;
  const diskHits: number[] = [];

  for (let phi = 0; phi < MAX_ANGLE; phi += h) {
    // One RK4 step.
    const a1 = bend(u);
    const w2 = w + (a1 * h) / 2;
    const a2 = bend(u + (w * h) / 2);
    const w3 = w + (a2 * h) / 2;
    const a3 = bend(u + (w2 * h) / 2);
    const w4 = w + a3 * h;
    const a4 = bend(u + w3 * h);
    const nextU = u + (h / 6) * (w + 2 * w2 + 2 * w3 + w4);
    const nextW = w + (h / 6) * (a1 + 2 * a2 + 2 * a3 + a4);

    while (crossing <= phi + h) {
      const uc = hermite(u, w, nextU, nextW, h, (crossing - phi) / h);
      if (uc >= 1 / DISK_OUTER && uc <= 1 / DISK_INNER) diskHits.push(1 / uc);
      crossing += Math.PI;
    }

    if (nextU >= 1) return { captured: true, escapeAngle: NaN, diskHits };
    if (nextU <= 0) {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2;
        if (hermite(u, w, nextU, nextW, h, mid) > 0) lo = mid;
        else hi = mid;
      }
      return { captured: false, escapeAngle: phi + h * hi, diskHits };
    }
    u = nextU;
    w = nextW;
  }
  return { captured: true, escapeAngle: NaN, diskHits };
}

/**
 * How much the disk's motion and gravity shift the light we receive.
 * Above 1 the light is boosted (gas coming toward us); below 1 it is dimmed.
 * Received brightness changes by this number to the 4th power.
 *
 * @param r distance of the gas from the hole
 * @param r0 camera distance
 * @param sweep how strongly the light travels with the disk's rotation: angular momentum / energy
 */
export function frequencyShift(r: number, r0: number, sweep: number): number {
  const orbitRate = Math.sqrt(0.5 / (r * r * r));
  return Math.sqrt(1 - 1.5 / r) / (Math.sqrt(1 - 1 / r0) * (1 - orbitRate * sweep));
}
