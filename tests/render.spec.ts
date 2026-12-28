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

test('stars stay round points however much the light is bent', async ({ page }) => {
  const size = 900;
  await page.goto('/?capture');
  await page.waitForFunction(() => 'capture' in window);
  const gray = await page.evaluate(
    (s) => (window as unknown as { capture: Capture }).capture('stars', 15, 8, 50, s),
    size,
  );

  // Group touching bright pixels into spots and measure how long each one is.
  const seen = new Uint8Array(size * size);
  const lengths: number[] = [];
  for (let start = 0; start < gray.length; start++) {
    if (seen[start] || gray[start]! < 90) continue;
    const stack = [start];
    seen[start] = 1;
    let [left, right, low, high] = [size, 0, size, 0];
    while (stack.length > 0) {
      const at = stack.pop()!;
      const x = at % size;
      const y = Math.floor(at / size);
      left = Math.min(left, x);
      right = Math.max(right, x);
      low = Math.min(low, y);
      high = Math.max(high, y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const next = (y + dy) * size + x + dx;
        if (x + dx < 0 || x + dx >= size || y + dy < 0 || y + dy >= size) continue;
        if (seen[next] || gray[next]! < 90) continue;
        seen[next] = 1;
        stack.push(next);
      }
    }
    lengths.push(Math.max(right - left, high - low) + 1);
  }
  lengths.sort((a, b) => a - b);
  const longest = lengths.at(-1)!;
  console.log(`stars: ${lengths.length} spots, longest ${longest} px`);
  expect(lengths.length).toBeGreaterThan(100);
  expect(longest).toBeLessThanOrEqual(8);

  // No light comes from inside the shadow.
  const mid = size / 2;
  expect(gray[mid * size + mid]).toBe(0);
});

test('every shader asks for full precision, which phones do not give by default', async ({ page }) => {
  await page.addInitScript(() => {
    const sources: string[] = [];
    Object.assign(window, { sources });
    const original = WebGL2RenderingContext.prototype.shaderSource;
    WebGL2RenderingContext.prototype.shaderSource = function (shader, source) {
      if (source.includes('outColor')) sources.push(source);
      original.call(this, shader, source);
    };
  });
  await page.goto('/');
  const sources = (): Promise<string[]> =>
    page.evaluate(() => (window as unknown as { sources: string[] }).sources);
  // The scene, the smoke pattern, two blurs and the final picture.
  await expect.poll(async () => (await sources()).length).toBe(5);
  for (const source of await sources()) {
    for (const type of ['float', 'int', 'sampler2D']) {
      expect(source).toContain(`precision highp ${type};`);
    }
  }
});
