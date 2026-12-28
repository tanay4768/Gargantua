import { expect, test } from '@playwright/test';
import { diskAngle, shadowAngle, traceRay } from '../src/physics/ray';

const SIZE = 1000;
type Capture = (
  mode: string,
  distance: number,
  elevation: number,
  fov: number,
  size: number,
) => number[];

// The field of view changes so the shadow is always large enough to measure well.
for (const { distance, fov } of [
  { distance: 4, fov: 90 },
  { distance: 15, fov: 40 },
  { distance: 40, fov: 16 },
]) {
  test(`shadow has the right size from distance ${distance}`, async ({ page }) => {
    await page.goto('/?capture');
    await page.waitForFunction(() => 'capture' in window);
    const gray = await page.evaluate(
      ([d, f, s]) => (window as unknown as { capture: Capture }).capture('grid', d!, 20, f!, s!),
      [distance, fov, SIZE],
    );

    const mid = SIZE / 2;
    const dark = (x: number, y: number): boolean => gray[y * SIZE + x] === 0;
    let across = 0;
    let down = 0;
    let area = 0;
    for (let i = 0; i < SIZE; i++) {
      if (dark(i, mid)) across++;
      if (dark(mid, i)) down++;
      for (let j = 0; j < SIZE; j++) if (dark(i, j)) area++;
    }
    const expected =
      ((Math.tan(shadowAngle(distance)) / Math.tan((fov * Math.PI) / 360)) * SIZE) / 2;
    const measured = { across: across / 2, down: down / 2, area: Math.sqrt(area / Math.PI) };
    console.log(`distance ${distance}: expected radius ${expected.toFixed(2)} px`, measured);

    const limit = Math.max(1, expected * 0.02);
    expect(Math.abs(measured.across - expected)).toBeLessThan(limit);
    expect(Math.abs(measured.down - expected)).toBeLessThan(limit);
    // The area check catches a shadow that is not round.
    expect(Math.abs(measured.area - expected)).toBeLessThan(limit);
  });
}

test('disk is hit at the same places as in the reference', async ({ page }) => {
  const size = 400;
  const fov = 60;
  await page.goto('/?capture');
  await page.waitForFunction(() => 'capture' in window);
  for (const [distance, elevation] of [
    [15, 8],
    [15, 60],
    [6, -20],
  ] as const) {
    const gray = await page.evaluate(
      ([d, e, f, s]) =>
        (window as unknown as { capture: Capture }).capture('radius', d!, e!, f!, s!),
      [distance, elevation, fov, size],
    );
    const scale = Math.tan((fov * Math.PI) / 360);
    let checked = 0;
    let hits = 0;
    let wrong = 0;
    let worst = 0;
    for (let y = 1; y < size; y += 5) {
      for (let x = 1; x < size; x += 5) {
        const sx = (((x + 0.5) / size) * 2 - 1) * scale;
        const sy = (((y + 0.5) / size) * 2 - 1) * scale;
        const crossing = diskAngle((elevation * Math.PI) / 180, Math.atan2(sx, sy));
        const expected = traceRay(distance, Math.atan(Math.hypot(sx, sy)), crossing).diskHits[0];
        const level = gray[y * size + x]!;
        checked++;
        if (expected) hits++;
        if ((expected !== undefined) !== level > 0) wrong++;
        else if (expected) {
          worst = Math.max(worst, Math.abs(((level / 255 - 0.1) / 0.9) * 9 + 3 - expected));
        }
      }
    }
    console.log(
      `disk ${distance}/${elevation}: ${checked} rays, ${hits} hits, ${wrong} wrong, worst ${worst.toFixed(3)}`,
    );
    expect(hits).toBeGreaterThan(checked * 0.05);
    expect(wrong / checked).toBeLessThan(0.005);
    // One gray level is 0.04, so 0.06 allows rounding and little else.
    expect(worst).toBeLessThan(0.06);
  }
});
