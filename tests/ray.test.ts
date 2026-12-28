import { describe, expect, it } from 'vitest';
import { diskAngle, frequencyShift, SHADOW_IMPACT, shadowAngle, traceRay } from '../src/physics/ray';

const DEG = Math.PI / 180;
const NO_DISK = Infinity;

/** Finds the view angle where rays switch from falling in to escaping. */
function measuredShadow(r0: number): number {
  let falls = 0.01 / r0; // aimed almost exactly at the hole, from any distance
  let escapes = Math.PI / 2;
  for (let i = 0; i < 40; i++) {
    const mid = (falls + escapes) / 2;
    if (traceRay(r0, mid, NO_DISK).captured) falls = mid;
    else escapes = mid;
  }
  return escapes;
}

describe('light bending', () => {
  // Exact angles from plan.md, section 1, typed in by hand so they do not depend on our code.
  it.each([
    [4, 34.229],
    [8, 17.685],
    [15, 9.633],
    [40, 3.677],
  ])('draws the shadow at the exact size from distance %d', (r0, degrees) => {
    expect(Math.abs(measuredShadow(r0) / DEG / degrees - 1)).toBeLessThan(0.001);
    expect(Math.abs(shadowAngle(r0) / DEG / degrees - 1)).toBeLessThan(0.001);
  });

  it('gives a shadow edge of 2.598 seen from far away', () => {
    expect(SHADOW_IMPACT).toBeCloseTo(2.598, 3);
    const r0 = 100_000;
    expect(Math.abs((r0 * Math.sin(measuredShadow(r0))) / 2.598 - 1)).toBeLessThan(0.001);
  });

  it('bends distant rays by about 2 / b', () => {
    const r0 = 1e6;
    const b = 100;
    const ray = traceRay(r0, Math.asin(b / r0), NO_DISK);
    // A straight ray would sweep 180 degrees around the hole, less the small starting angle.
    const bend = ray.escapeAngle - (Math.PI - Math.asin(b / r0));
    expect(Math.abs(bend / (2 / b) - 1)).toBeLessThan(0.03);
  });

  it('sends a ray aimed directly away straight out', () => {
    const ray = traceRay(10, Math.PI - 1e-3, NO_DISK);
    expect(ray.captured).toBe(false);
    expect(ray.escapeAngle).toBeLessThan(0.01);
  });
});

describe('disk crossings', () => {
  it('finds the disk at the right radius where bending is weak', () => {
    // Camera far above the disk, looking down past the hole: nearly a straight line.
    const r0 = 1000;
    const view = Math.atan(11 / r0);
    const ray = traceRay(r0, view, Math.PI / 2);
    expect(ray.diskHits.length).toBeGreaterThan(0);
    expect(ray.diskHits[0]).toBeGreaterThan(9.5);
    expect(ray.diskHits[0]).toBeLessThan(11);
  });

  it('shows the far side of the disk above the shadow', () => {
    // Camera nearly level with the disk, looking just over the top of the shadow.
    const r0 = 20;
    const elevation = 5 * DEG;
    const ray = traceRay(r0, shadowAngle(r0) * 1.3, diskAngle(elevation, 0));
    expect(ray.captured).toBe(false);
    expect(ray.diskHits.length).toBeGreaterThan(0);
  });

  it('never reports a crossing outside the disk', () => {
    for (let i = 1; i < 200; i++) {
      for (const hit of traceRay(15, i * 0.004, 2.8).diskHits) {
        expect(hit).toBeGreaterThanOrEqual(3);
        expect(hit).toBeLessThanOrEqual(12);
      }
    }
  });
});

describe('brighter side of the disk', () => {
  const FAR = 1e9;

  it('dims light from the inner edge to 0.7071 seen from directly above', () => {
    expect(frequencyShift(3, FAR, 0)).toBeCloseTo(Math.SQRT1_2, 6);
  });

  it('matches special relativity for gas moving straight at or away from us', () => {
    // At r = 3 the gas moves at half the speed of light, and gravity alone gives sqrt(1 - 1/3).
    const gravity = Math.sqrt(1 - 1 / 3);
    const sweep = 3 / gravity; // light leaving along the direction of motion
    expect(frequencyShift(3, FAR, sweep)).toBeCloseTo(gravity * Math.sqrt(1.5 / 0.5), 6);
    expect(frequencyShift(3, FAR, -sweep)).toBeCloseTo(gravity * Math.sqrt(0.5 / 1.5), 6);
  });
});
