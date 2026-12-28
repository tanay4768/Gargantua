# Plan: Gargantua, versions 1 and 2

Status: ACCEPTED 2026-12-28
Source: [intent.md](intent.md), [spec.md](spec.md)

**Owner's change on acceptance:** work in grayscale first, so attention stays on the shape. Color starts in step 6.

## 1. Changes to the spec that need approval

I tested the design with throwaway scripts before writing this plan. Three things should change.

### Change 1: correct the camera (a mistake in the spec)

Close to a black hole, space itself is stretched, so a camera there sees angles differently. The spec left this out. Without the correction the shadow is drawn too large:

| Camera distance | Correct shadow half-angle | Spec as written | Error |
|---|---|---|---|
| 4 | 34.23° | 38.15° | 11.5% |
| 8 | 17.69° | 18.82° | 6.4% |
| 15 | 9.63° | 9.96° | 3.4% |
| 40 | 3.68° | 3.72° | 1.3% |

**Fix:** multiply the part of each ray that points toward or away from the black hole by `sqrt(1 - 1/r)`, where `r` is the camera distance. In the test this matched the exact answer to within 0.01%.

### Change 2: step by angle, not by distance

The usual shader moves each ray forward a small distance at a time. For a non-spinning black hole, a ray stays in a flat plane, so we can step by the angle travelled around the hole instead. The equation becomes very small: `u'' = 1.5u² - u`, where `u = 1/r`.

It also tells us exactly at which angles the ray can cross the disk, so we never have to search for the crossing.

| Method | Average steps per ray | Wrong pixels | Sky direction error (95% of rays are below) |
|---|---|---|---|
| By distance, typical step | 91 | 0.08% | 0.313° |
| By distance, fine step | 225 | 0.03% | 0.052° |
| **By angle, 15° steps (RK4)** | **13** | **0.01%** | **0.005°** |

RK4 is a more careful way of stepping that does four small calculations per step. So 13 steps means about 52 calculations, but each is much simpler than a distance step.

### Change 3: a smaller table for version 2

Bruneton's method uses a 512 × 512 table for every possible camera distance, plus a second table for the disk. We only ever have one camera distance at a time, so we can build a table for just that distance and rebuild it when the visitor zooms.

| Table | Time to build (this laptop's CPU) | Wrong pixels | Disk position error (95% of rays are below) |
|---|---|---|---|
| 256 × 64 | 1.0 ms | 0.11% | 0.017 |
| **512 × 128** | **2.6 ms** | **0.02%** | **0.004** |

A frame at 60 fps has 16.7 ms, so rebuilding while zooming looks affordable. There is nothing to download.

**What these tests do and don't show:** they used 12,000 random rays at camera distances 6, 15 and 30, on the CPU with high-precision numbers. They show accuracy and step counts. They do **not** show GPU speed; step 3 measures that.

**Is this new?** The ingredients are known: Bruneton's paper uses the angle equation, and it cites earlier work with tables for a fixed camera distance. Our contribution is the combination, the measurements and the adaptive quality. We should say that, and not claim to have invented the method.

## 2. What each field contributes

| Field | Idea we use | Where | How we know it helped |
|---|---|---|---|
| Physics | Light bending, camera correction, brighter approaching side | Steps 2 to 4 | Tests against exact results |
| Mathematics | Step by angle; use symmetry to turn a 3D problem into a 2D one | Steps 2, 3, 9 | Error and step counts |
| Computer architecture | Trade memory for calculation; keep the table small so it suits the GPU's cache; avoid pixels waiting for their slowest neighbour | Step 9 | Frame time before and after |
| Optics | Glow spreads from bright areas, as in a real lens; stars get brighter where light is focused | Steps 5, 6 | Side-by-side images |
| Cinematography | Low camera angle, exposure that keeps detail in the bright disk, slow opening move | Step 6 | Tanay's judgment |
| Software engineering | Tests first, small commits, measured decisions | Every step | Git history |

**Rule for optimizations:** one change at a time, measured before and after. Keep it only if the frame gets at least 10% faster and the picture stays within the limits in section 5. Failed experiments are recorded too.

## 3. Files

| File | Purpose |
|---|---|
| `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html` | Project setup |
| `CLAUDE.md` | Commands, conventions, and mistakes not to repeat |
| `src/main.ts` | Starts everything and runs the frame loop |
| `src/physics/ray.ts` | Reference ray calculation on the CPU; the "truth" for tests |
| `src/shaders/blackhole.frag` | Light bending, disk and stars on the GPU |
| `src/blackhole.ts` | Connects the shader to Three.js; used by the page, the tests and the benchmark |
| `src/camera.ts` | Orbit, zoom, touch and the opening move |
| `src/fullscreen.ts` | Runs one shader over the whole picture; shared by the drawing and glow stages |
| `src/noise.ts` | Makes the smoke pattern once at startup, as a small image on the GPU |
| `src/post.ts` | Glow, exposure and color |
| `src/tune.ts` | Controls for choosing the look, opened with `?tune`; not loaded for visitors |
| `src/bench.ts` | Records frame times and which GPU was used; opened with `?bench` |
| `src/physics/table.ts` | Version 2: builds the table |
| `src/quality.ts` | Version 2: adapts quality to measured speed |
| `tests/ray.test.ts`, `tests/table.test.ts` | Physics tests |
| `tests/quality.test.ts` | Adaptive quality on simulated devices |
| `tests/render.spec.ts` | Measures the shadow in the real picture |
| `measurements.md` | Every before-and-after result |
| `README.md`, `docs/` | Introduction for visitors, with pictures from the real page |
| `.github/workflows/deploy.yml` | Tests, builds and publishes |

Main packages: Three.js 0.188, Vite 8.4, TypeScript 7.1, Vitest 5.1, Playwright 1.66. Playwright will use the Edge browser already on this machine if possible, which avoids downloading another one.

## 4. Order of work

Each step ends with passing checks and one commit. **Stop** marks a point where Tanay looks before we continue.

### Version 1 (day 2, 28 December)

1. **Set up** the project and `CLAUDE.md`. Update the spec with the approved changes.
2. **Reference physics.** Write the tests first, watch them fail, then write `ray.ts`.
3. **Shadow on the GPU**, with a grid as the sky so bending is easy to see. Measure the shadow. Record the first speed on the Intel Iris Xe. **Stop: does it bend correctly, and is the speed on track?**
4. **Disk.** Use a plain gray checker pattern first to check the shape, as the film team did with colored patches. Then add swirl, rotation and the brighter side, still in grayscale. **Stop: choose the brightness strength.**
5. **Stars**, generated in the shader and kept as sharp points instead of streaks.
6. **Camera and film look:** controls, opening move, framing, color, glow, exposure. Added at this checkpoint by the owner: smoke at the edges and irregular glow (planets were tried and removed). **Stop: does it look like Gargantua?**
7. **Finish and publish:** fallback image, reduced motion, deployment. **Stop: publishing needs Tanay's explicit yes.**

### Version 2 (day 3, 29 December)

8. **Baseline.** Record frame times at the opening view, close up (distance 4) and far away (distance 40).
9. **Table, only if still worthwhile.** Step 3 measured light bending at about 2.5 ms of a 16.7 ms frame on the Iris Xe, so first check on the phone whether bending is a large part of the frame. If it is, build `table.ts` with tests, switch the shader to it, and compare pictures and speed with version 1.
10. **Adaptive quality.** Lower the resolution. Avoid flickering between levels. Done on 28 December, before steps 7 to 9, because the smoke left no spare time per frame.
11. **Real devices and loading.** Test on the Realme 12x 5G and with a simulated 4G connection.
12. **Results.** Complete `measurements.md` and publish version 2. **Stop: publishing needs Tanay's explicit yes.**

**If time is short:** should the table not work by midday on day 3, skip step 9 and ship version 1's method with adaptive quality. With only about 13 steps per ray, that may already be fast enough.

**Only if step 9 leaves bending as a large part of the frame:** save the bending result while the camera is still, and redraw only the moving disk.

## 5. Proof

| Claim | Check | Limit |
|---|---|---|
| Shadow edge is right | `ray.test.ts` against `2.598` | 0.1% |
| Weak bending is right | `ray.test.ts` against `2 / b` at large distances | 3% at `b = 100` |
| Camera correction is right | `ray.test.ts` against the four exact angles in section 1 | 0.1% |
| GPU matches the physics | `render.spec.ts` measures the shadow at distances 4, 15 and 40 | 2% or 1 pixel, whichever is larger |
| Table matches the reference | `table.test.ts` on random rays | Under 0.1% wrong pixels |
| Version 2 looks the same | Compare pictures from three fixed cameras | No difference visible to Tanay; numeric difference recorded |
| 60 fps on the Iris Xe at 1080p | `?bench`, 95% of frames | Under 16.7 ms |
| 30 fps on a phone | `?bench`, 95% of frames | Under 33.3 ms |
| Small download | Build output, compressed | Under 500 KB |
| Fast first image | Browser test with simulated 4G | Under 3 s |

## 6. Risks

1. **GPU speed is still unknown.** Fewer steps should help, but step 3 is the first real measurement. If it is slow there, we rethink before building more.
2. **GPUs use less precise numbers than the CPU tests.** Rays close to the shadow edge are the most sensitive. The picture test covers this.
3. **The tests share our assumptions.** Checking against exact formulas, not only against our own code, reduces this.
4. **Changes 2 and 3 only work without spin.** Version 3 will need a different method. The spec already accepts this.
5. **Too many ideas for the time left.** Anything not listed in section 4 goes on a later list.
6. **The browser may choose the wrong GPU.** Every measurement records the GPU name.

## 7. Decisions for the owner

1. The three spec changes in section 1: **approved**.
2. Test phone: **Realme 12x 5G**.
3. Public GitHub repository: **yes**. Publishing itself still needs a separate yes in step 7.
