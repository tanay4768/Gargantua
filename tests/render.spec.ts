import { expect, test } from '@playwright/test';
import { shadowAngle } from '../src/physics/ray';

const SIZE = 1000;
type Capture = (distance: number, elevation: number, fov: number, size: number) => number[];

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
      ([d, f, s]) => (window as unknown as { capture: Capture }).capture(d!, 20, f!, s!),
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
