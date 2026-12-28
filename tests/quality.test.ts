import { describe, expect, it } from 'vitest';
import { AdaptiveQuality, detailLimit, pixelRatio, startScale } from '../src/quality';

/**
 * Pretends to be a device. A frame costs `fixed` plus `full` at full resolution, shrinking with the
 * number of pixels, and the screen only shows frames at its own refresh rate.
 */
function simulate(
  device: { fixed: number; full: number; hz: number; pixels?: number },
  seconds: number,
  start = 1,
) {
  const quality = new AdaptiveQuality(start);
  if (device.pixels) quality.detailLimit = detailLimit(device.pixels);
  const refresh = 1000 / device.hz;
  const history: { at: number; scale: number; ms: number }[] = [];
  let changes = 0;
  for (let at = 0; at < seconds * 1000; ) {
    const cost = device.fixed + device.full * quality.scale ** 2;
    const ms = Math.max(1, Math.ceil(cost / refresh)) * refresh;
    at += ms;
    if (quality.frame(ms)) changes++;
    history.push({ at, scale: quality.scale, ms });
  }
  const last = history.filter(({ at }) => at > (seconds - 20) * 1000);
  const slow = last.filter(({ ms }) => ms > 20).length / last.length;
  return { quality, history, changes, last, slow };
}

describe('adaptive quality', () => {
  it('keeps full resolution on a fast device', () => {
    const { quality, changes } = simulate({ fixed: 1, full: 8, hz: 60 }, 60);
    expect(quality.scale).toBe(1);
    expect(changes).toBe(0);
  });

  it('climbs to full resolution when it starts too low', () => {
    expect(simulate({ fixed: 1, full: 8, hz: 60 }, 60, 0.5).quality.scale).toBe(1);
  });

  it('finds a size that runs at 60 fps on a slower laptop', () => {
    const { quality, slow } = simulate({ fixed: 1, full: 24, hz: 60 }, 120);
    expect(quality.scale).toBeLessThan(0.85);
    expect(quality.scale).toBeGreaterThanOrEqual(0.6);
    expect(slow).toBeLessThan(0.05);
  });

  it('reacts within 2 seconds when frames are slow', () => {
    const { history } = simulate({ fixed: 1, full: 24, hz: 60 }, 5);
    expect(history.find(({ scale }) => scale < 1)!.at).toBeLessThan(2000);
  });

  it('settles down instead of switching back and forth', () => {
    const { changes } = simulate({ fixed: 1, full: 24, hz: 60 }, 300);
    expect(changes).toBeLessThan(20);
  });

  it('accepts 30 fps on a weak phone rather than turning the picture to mush', () => {
    const { quality, last } = simulate({ fixed: 4, full: 75, hz: 60 }, 120, 0.6);
    expect(quality.scale).toBeGreaterThanOrEqual(0.5);
    expect(last.every(({ ms }) => ms < 34)).toBe(true);
  });

  it('keeps going for 60 fps on a 4K screen, where half resolution is still sharp', () => {
    const { quality, slow } = simulate({ fixed: 7, full: 64, hz: 60, pixels: 3840 * 2160 }, 120, 0.5);
    expect(quality.scale).toBeLessThan(0.5);
    expect(slow).toBeLessThan(0.05);
  });

  it('works on a 120 Hz screen', () => {
    const { quality, slow } = simulate({ fixed: 1, full: 24, hz: 120 }, 120);
    expect(quality.scale).toBeGreaterThanOrEqual(0.6);
    expect(slow).toBeLessThan(0.05);
  });

  it('starts full size on a 1080p laptop and smaller on 4K screens and phones', () => {
    expect(startScale(1920 * 1080, false)).toBe(1);
    expect(startScale(3840 * 2160, false)).toBeCloseTo(0.5, 1);
    expect(startScale(824 * 1830, true)).toBeLessThan(0.75);
  });

  it('limits the picture size on a phone in desktop site mode, and leaves normal screens alone', () => {
    const ratio = pixelRatio(980 * 1650, 3, true);
    expect(980 * 1650 * ratio ** 2).toBeCloseTo(1920 * 1080, -1);
    expect(pixelRatio(360 * 606, 3, true)).toBe(2);
    expect(pixelRatio(1536 * 864, 1.25, false)).toBe(1.25);
  });

  it('ignores the long gap after switching to another tab', () => {
    const quality = new AdaptiveQuality(1);
    for (let i = 0; i < 200; i++) quality.frame(i % 20 === 0 ? 5000 : 16.7);
    expect(quality.scale).toBe(1);
  });
});
