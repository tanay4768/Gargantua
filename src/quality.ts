/**
 * Pixels to start with, before anything is measured. A 1080p screen starts at full resolution.
 * Touch screens start lower because phone GPUs are weaker. A wrong guess is corrected in seconds.
 */
const START_PIXELS = { mouse: 2_100_000, touch: 700_000 };

export function startScale(pixels: number, touch: boolean): number {
  return Math.min(1, Math.sqrt((touch ? START_PIXELS.touch : START_PIXELS.mouse) / pixels));
}

/** Phones in "Desktop site" mode claim a huge page, so limit what counts as full resolution. */
const MOST_PIXELS = { mouse: 3840 * 2160, touch: 1920 * 1080 };

/** Screen pixels to draw per page pixel, before adapting. */
export function pixelRatio(pagePixels: number, deviceRatio: number, touch: boolean): number {
  const most = touch ? MOST_PIXELS.touch : MOST_PIXELS.mouse;
  return Math.min(deviceRatio, 2, Math.sqrt(most / pagePixels));
}

/** Share of full resolution, per side. At 0.5 a quarter of the pixels are drawn. */
const LEVELS = [1, 0.85, 0.72, 0.6, 0.5, 0.42, 0.35] as const;

const DETAIL_LIMIT = 0.6;
/** 60% of 1080p per side. Larger screens may go below 60% before the picture looks soft. */
const DETAIL_PIXELS = 1152 * 648;

/** The scale at which a screen with this many pixels starts to look soft. */
export function detailLimit(pixels: number): number {
  return Math.min(DETAIL_LIMIT, Math.sqrt(DETAIL_PIXELS / pixels));
}

const SMOOTH_MS = 19; // a little over 1/60 s, to allow for uneven timing
const ACCEPTABLE_MS = 36; // a little over 1/30 s

const WINDOW_FRAMES = 24;
const WINDOW_MS = 800;
const MIN_FRAMES = 6;
/** Longer gaps mean the page was hidden or busy, not that drawing is slow. */
const IGNORE_MS = 250;

const FIRST_WAIT_MS = 4_000;
const LONGEST_WAIT_MS = 240_000;

/**
 * Picks the drawing resolution from measured frame times, so visitors never have to choose.
 *
 * It lowers quality quickly, since stutter is annoying, and raises it carefully. Screens hide how
 * much time is left over, so the only way to find out is to try. Each failed try doubles the wait
 * before the next one, which stops it from switching back and forth.
 */
export class AdaptiveQuality {
  /** Above this scale we insist on 60 fps. At or below it, detail matters more and 30 fps will do. */
  detailLimit = DETAIL_LIMIT;
  private level: number;
  private times: number[] = [];
  private elapsed = 0;
  private smoothFor = 0;
  private wait = FIRST_WAIT_MS;
  private trying = false;

  /** @param start first scale to use; the nearest level at or below it is chosen */
  constructor(start: number) {
    const found = LEVELS.findIndex((scale) => scale <= start);
    this.level = found < 0 ? LEVELS.length - 1 : found;
  }

  get scale(): number {
    return LEVELS[this.level]!;
  }

  /** Call once per frame with the time since the last one. Returns true if the scale changed. */
  frame(ms: number): boolean {
    if (ms > IGNORE_MS) {
      this.restart();
      return false;
    }
    this.times.push(ms);
    this.elapsed += ms;
    const enough = this.times.length >= WINDOW_FRAMES || this.elapsed >= WINDOW_MS;
    if (!enough || this.times.length < MIN_FRAMES) return false;

    // Three quarters of the frames must be fast enough, so a rare hiccup changes nothing.
    const sorted = this.times.sort((a, b) => a - b);
    const typical = sorted[Math.floor(sorted.length * 0.75)]!;
    const elapsed = this.elapsed;
    this.restart();

    const before = this.level;
    const limit = this.scale > this.detailLimit ? SMOOTH_MS : ACCEPTABLE_MS;
    if (typical > limit) this.lower(limit / typical);
    else if (typical <= SMOOTH_MS) this.maybeRaise(elapsed);
    return this.level !== before;
  }

  private lower(timeRatio: number): void {
    if (this.trying) this.wait = Math.min(this.wait * 2, LONGEST_WAIT_MS);
    this.trying = false;
    this.smoothFor = 0;
    // Time grows with the number of pixels, so this is the share of pixels we can afford. Screens
    // round slow frames up to a whole refresh, so go no more than two levels at once.
    const affordable = this.scale * Math.sqrt(timeRatio);
    const lowest = Math.min(this.level + 2, LEVELS.length - 1);
    do {
      if (this.level >= lowest) break;
      this.level++;
    } while (this.scale > affordable);
  }

  private maybeRaise(elapsed: number): void {
    this.smoothFor += elapsed;
    if (this.smoothFor < this.wait || this.level === 0) return;
    this.level--;
    this.trying = true;
    this.smoothFor = 0;
  }

  private restart(): void {
    this.times = [];
    this.elapsed = 0;
  }
}
