# Measurements

All times are milliseconds to draw one frame, shown as median / 95th percentile (95% of samples were faster). Lower is better. A frame at 60 fps has 16.7 ms.

## Step 3: shadow and sky grid only (2026-12-28)

No disk, stars, glow or color yet, so later steps will be slower.

### Speed at 1920 × 1080

| GPU | Opening view (distance 15) | Close (distance 4) | Far (distance 40) |
|---|---|---|---|
| Intel Iris Xe | 2.51 / 2.71 | 1.63 / 1.75 | 2.45 / 2.53 |
| NVIDIA RTX 3050 Laptop | 1.91 / 10.01 | 1.47 / 5.31 | 1.35 / 7.04 |

The NVIDIA results vary a lot between samples. The cause was not investigated, so do not use them to compare the two chips.

### Is the timer right?

On the Intel Iris Xe, median only:

| Picture size | Opening | Close | Far |
|---|---|---|---|
| 960 × 540 | 1.03 | 0.81 | 0.84 |
| 1920 × 1080 | 2.54 | 1.63 | 2.41 |
| 3840 × 2160 | 9.90 | 6.58 | 9.71 |

From 1080p to 4K there are 4 times the pixels, and the times grew 3.9 to 4.0 times. So the timer really is measuring GPU work. One run at 1080p had a 95th percentile of 11.96 ms in the opening view; two others had 2.71 and 4.81. Another copy of the page was open during these runs.

### Accuracy of the picture

Shadow radius in pixels, in a 1000 × 1000 picture:

| Camera distance | Expected | Measured (across / down / from area) |
|---|---|---|
| 4 | 340.17 | 340 / 340 / 340.18 |
| 15 | 233.16 | 233 / 233 / 233.14 |
| 40 | 228.64 | 229 / 229 / 228.64 |

### What we learned

- Light bending uses about 15% of the 60 fps budget on the Intel chip. The table planned for step 9 can save at most that, so check whether it is still worth building.
- Close up is the cheapest view, not the most expensive as the spec expected. Rays that fall in stop early.

## Step 4: grayscale disk (2026-12-28)

Adds the disk with swirl, rotation and the brighter side. No stars, glow or color yet. Intel Iris Xe, median / 95th percentile:

| Picture size | Opening | Close | Far |
|---|---|---|---|
| 1920 × 1080 | 6.42 / 6.84 | 6.50 / 6.75 | 4.23 / 4.51 |
| 3840 × 2160 | 17.13 / 24.26 | 23.06 / 23.46 | 16.00 / 16.35 |

- The disk adds 2 to 5 ms per frame at 1080p, more than the light bending itself. The likely cost is its swirl pattern and the extra samples on the inner ring, but these were not timed separately.
- 4 times the pixels took 2.7 to 3.8 times as long. The extra samples follow a thin ring, so they grow more slowly than the picture area.
- The NVIDIA chip and the phone were not measured in this step.

### Accuracy of the disk

The place where each ray first hits the disk, compared with `ray.ts` for 6,400 rays per view:

| Camera distance / elevation | Hit or miss wrong | Largest distance error |
|---|---|---|
| 15 / 8° | 0 | 0.052 |
| 15 / 60° | 0 | 0.020 |
| 6 / -20° | 1 | 0.034 |

The picture stores this distance in steps of about 0.04, so most of the error is rounding.

## Step 5: stars (2026-12-28)

Intel Iris Xe at 1920 × 1080, median / 95th percentile. Two runs agreed to within 0.05 ms; the second is shown.

| | Opening | Close | Far |
|---|---|---|---|
| Before (step 4) | 6.42 / 6.84 | 6.50 / 6.75 | 4.23 / 4.51 |
| After | 8.74 / 9.10 | 7.74 / 8.19 | 6.33 / 6.66 |

- Stars add 1.2 to 2.3 ms per frame. That leaves about 7.6 ms of the 16.7 ms budget for color and glow in the slowest view.
- In a 900 × 900 picture, the test found 120 bright spots, and the longest was 5 pixels. So bending does not smear stars into streaks.

## Step 6: color, glow and film exposure (2026-12-28)

Intel Iris Xe at 1920 × 1080, median / 95th percentile. The slower of two runs is shown.

| | Opening | Close | Far |
|---|---|---|---|
| Before (step 5) | 8.74 / 9.10 | 7.74 / 8.19 | 6.33 / 6.66 |
| After | 11.85 / 12.39 | 10.58 / 11.10 | 9.29 / 10.11 |

- Color and glow add about 3 ms per frame. About 4 ms of the 16.7 ms budget is left in the slowest view.
- This meets the 60 fps laptop target in the benchmark. The benchmark times only the drawing, so it still has to be confirmed in normal use.
- The views are the fixed benchmark views from step 3, not the new opening view.

## Step 6b: smoke, planets and film exposure (2026-12-28)

Intel Iris Xe at 1920 × 1080, median / 95th percentile. Step 6 was measured with the preview page also drawing; the rows below it were measured with that page paused, so the comparison with step 6 is only approximate.

| | Opening | Close | Far |
|---|---|---|---|
| Before (step 6) | 11.85 / 12.39 | 10.58 / 11.10 | 9.29 / 10.11 |
| After, run 1 | 14.51 / 14.79 | 9.83 / 9.96 | 10.76 / 10.94 |
| After, run 2 | 16.56 / 16.90 | 9.88 / 10.01 | 10.77 / 11.05 |

- The opening view lands at either about 14.5 or 16.5 ms from run to run. The cause is not known. The slower case is just over the 16.7 ms limit, so version 2's adaptive quality is needed on this chip.

### Optimizations tried

Rule from plan.md: keep a change only if a view gets at least 10% faster.

| Change | Result | Kept? |
|---|---|---|
| Extra ring samples only where the ring is thin on screen | Close view 18.5 to 11.8 ms, 36% faster | Yes |
| Skip rays that pass well outside the smoke, and check both planets at once | Far view 12.0 to 10.7 ms, about 11% faster | Yes |
| 5 ring samples instead of 9 | Opening view about 5% faster | No |
| Stop following a ray once the smoke is opaque | Slightly slower | No |

Smoke and planets are checked by eye only; no automated test covers them.

## Step 10: adaptive quality (2026-12-28)

The real page in headless Edge on Intel Iris Xe, opening view, 15 to 30 seconds per size. Browser frame rate, not the off-screen timer used above. Look: 4,800 K, smoke 0.25, glow 0.33, exposure 1.95.

| Screen | Resolution it settles at | Frame rate |
|---|---|---|
| 1920 x 1080 | Moves between 100% and 85% | About 60 to 65 at 100%, 80 at 85% |
| 2560 x 1440 | 60% or 72% | About 75 at 60%, 60 at 72% |
| 3840 x 2160 | 35%, with short tries at 42% | 54 to 61 |

Two changes made 4K faster:

| Change | 4K frame rate |
|---|---|
| Before, at 50% resolution | About 39 |
| Cap the glow at half of 1080p per side | About 43 |
| Insist on 60 fps until the picture is down to 60% of 1080p, not 60% of the screen | About 54 to 61, at 35% |

- The cap also keeps the glow equally wide on all large screens. Before, it was narrower at 4K.
- 1080p is a borderline case on this chip, so it switches a few times in the first half minute. Longer runs were only simulated.
- Stars are a fixed number of pixels wide, so they look slightly larger at lower resolutions.
- The starting resolution for touch screens is a guess until the phone is tested.

## Planets removed (2026-12-28)

Removed at the owner's request. Intel Iris Xe at 1920 x 1080, off-screen timer, median of two runs each. Look as in step 10.

| | Opening | Close | Far |
|---|---|---|---|
| With planets | 17.47, 17.47 | 9.92, 9.91 | 10.81, 10.86 |
| Without | 12.44, 13.91 | 8.29, 8.21 | 9.08, 9.16 |

- 20% to 29% faster in the opening view and about 16% elsewhere. Every pixel had to check for planets, even though they covered very few.
- The step 10 table was measured with planets, so 1080p should now have more room.

## Step 11, first phone test (2026-12-28)

Realme 12x 5G, Chrome, read from the owner's screenshots. **The picture was broken**, so these speeds are only a hint: the disk was invisible and the stars sat in rows.

| Page layout | Speed shown |
|---|---|
| Normal | 41 fps at 60% resolution |
| Much wider, probably "Desktop site" mode | 17 fps at 35% resolution |

- Cause of the broken picture: fragment shaders may use 16-bit numbers unless told otherwise. 65535 is too large for a 16-bit decimal, so the random function returned 0 everywhere. Making it return 0 on the laptop gave the same picture. Asking for 32-bit numbers fixed it, confirmed on the phone below.
- Both rows would fit a similar cost per pixel if the second page was about 980 page pixels wide. Touch screens are now limited to the pixels of 1080p.

New parts test on Intel Iris Xe at 1920 x 1080, opening view, median / 95th percentile:

| Part | Time |
|---|---|
| Bending only | 5.10 / 5.15 |
| Bending, stars and glow | 8.01 / 8.28 |
| Everything | 12.51 / 12.99 |
| Everything, fewer disk samples | 10.51 / 10.67 |

Fewer samples is 16% faster and hard to tell apart at phone size. Visitors still get full detail everywhere until the phone has been measured.

## Step 11, second phone test (2026-12-28)

Realme 12x 5G, Chrome, normal page layout, full detail, phone charging. One reading from the owner's screenshot: **56 fps at 60% resolution**, with the disk, smoke and stars drawn correctly. The parts test has not been run on the phone yet.

## How to repeat

Run `npm run dev` and open `?bench`. Add `&scale=2` for 4K, or `&gpu=high` to ask for the faster GPU. The result names the GPU that was used. For the live frame rate and resolution, open `?tune`.
