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

## How to repeat

Run `npm run dev` and open `?bench`. Add `&scale=2` for 4K, or `&gpu=high` to ask for the faster GPU. The result names the GPU that was used.
