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

## How to repeat

Run `npm run dev` and open `?bench`. Add `&scale=2` for 4K, or `&gpu=high` to ask for the faster GPU. The result names the GPU that was used.
