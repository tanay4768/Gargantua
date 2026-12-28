# Spec: Gargantua, versions 1 and 2

Status: ACCEPTED 2026-12-27, amended 2026-12-28 (reasons and test results in [plan.md](plan.md), section 1)
Source: [intent.md](intent.md)

This covers what we build and why. The file-by-file steps go in `plan.md`.

## 1. Main decision: how to bend the light

For each pixel, we follow a light ray backwards from the camera and find out what it hits: the disk, the stars, or the black hole.

| Option | How it works | For | Against |
|---|---|---|---|
| A. Trace live | The GPU follows every ray in small steps, every frame | Simplest to build and check | Heaviest on the device |
| B. Look up | Ray paths are calculated in advance and stored in a small table; the GPU reads the answer | Far less work per pixel | Harder to build; errors are harder to spot |
| C. Play a video | Everything is rendered in advance | Light on the GPU | No free camera, large download |

**Decision:** A for version 1, B for version 2. C is rejected because visitors must be able to move around.

**Why not start with B?** A gives us a trusted picture to compare B against. It also means there is something to publish if B runs out of time.

**Trade-off to accept:** B works because a non-spinning black hole looks the same from every direction, so each ray stays in a flat plane and a small 2D table is enough. We build it for the current camera distance and rebuild it on zoom. Spin breaks that, so version 3 will probably need a different method.

## 2. Physics

Distances are measured in `rs`, the radius of the event horizon (the point of no return). So `rs = 1`.

| Item | Value | Use |
|---|---|---|
| Light bending | `u'' = 1.5u² - u`, where `u = 1/r` and the ray is followed by its angle around the black hole | Moves each ray, one step at a time |
| Camera correction | Multiply the part of each ray pointing toward or away from the black hole by `sqrt(1 - 1/r)`, where `r` is the camera distance | Without it, the shadow is up to 11.5% too large at `r = 4` |
| Light can circle the black hole | `r = 1.5` | Check |
| Shadow edge, seen from far away | `2.598` (exactly `3√3 / 2`) | Check |
| Inner edge of the disk | `r = 3` | The closest stable orbit |
| Outer edge of the disk | `r = 12` | Artistic choice, adjustable |
| Disk speed at the inner edge | half the speed of light | Brightness difference |

### Where we depart from physics

| Departure | Reason |
|---|---|
| Brightness difference is reduced by a strength setting from 0 (film) to 1 (physics); 0.8 chosen on 2026-12-28 | At full strength the side moving away can be more than 10 times dimmer; 0.8 keeps it easy to see |
| Colors are calculated from temperature, but the hottest part is set to 4,800 K | Chosen by the owner on 2026-12-28; gas around a real, feeding black hole is far hotter and would look blue-white |
| Rings from light that circles more than about once are faded out | They are far thinner than a pixel and showed up as scattered dots |
| Glow is added after rendering | Imitates a camera lens |
| The smoke is a moving pattern shaped to look turbulent, not simulated gas | A full gas simulation is far too slow |
| Planets are much larger and closer than real ones could be, and move without tidal effects | They would be too small to see |
| The second, bent image of each planet is hidden | It is thinner than a pixel and showed up as stray dots |
| The picture is tinted slightly pink | Matches the owner's film references |

## 3. What the visitor gets

- The page opens straight onto the black hole, slightly above the disk's edge, where the famous shape is clearest
- Drag or swipe to orbit; scroll or pinch to zoom
- The camera cannot go closer than `r = 4` or farther than `r = 40`
- The disk rotates by itself; it slows down if the visitor's system asks for reduced motion
- If WebGL 2 is unavailable, a still image and a short message appear instead

## 4. How it is put together

- **Three.js** handles the camera, input and screen setup
- **One full-screen shader** does the light bending, disk and stars. A shader is a small program that runs on the GPU for every pixel
- **A glow pass** runs afterwards at reduced resolution
- **Stars are generated in the shader**, so there is no image to download
- **Vite and TypeScript** for building. TypeScript catches many mistakes before the page runs, which helps when reviewing AI-written code
- **Static site** with no server. Proposed host: GitHub Pages

## 5. Adapting to the device (version 2)

We measure instead of guessing, because browsers reveal little about the hardware.

1. Start at a moderate internal resolution, lower on small screens
2. Measure the time between frames
3. If it stays too slow, lower the resolution. The glow has a fixed maximum size, so it needs no levels of its own
4. If there is clear headroom, raise quality again, slowly enough that it does not flicker between levels. Each failed try doubles the wait before the next
5. Insist on 60 fps while the picture is still sharp. Below 60% of 1080p per side, accept 30 fps rather than blur it further

**Connection speed:** the quality level does not depend on it. We keep the total download under 500 KB compressed so that every connection works. This narrows the original intent, which listed connection as something to adapt to.

## 6. How we prove it works

| Claim | Evidence |
|---|---|
| Light bends correctly | Automated test: the ray calculation gives a shadow edge within 1% of 2.598 |
| Weak bending is correct | Automated test: distant rays bend by about `2 / b`, where `b` is how far off-center the ray is aimed |
| The GPU version matches | Measure the shadow in a screenshot against the predicted size, within 2% |
| Version 2 matches version 1 | Compare images from the same camera positions |
| 60 fps on a laptop | Frame times recorded on the Intel Iris Xe at 1080p, before and after |
| 30 fps on a phone | Frame times recorded on a real phone |
| Loads fast | Browser test with a simulated 4G connection |
| Looks like Gargantua | Tanay's judgment |

## 7. Concerns

1. **Close-up views cost the most**, because the black hole fills the screen. Performance must be measured there, not only at the starting view.
2. **Rays near the shadow edge are sensitive.** Steps that are too large give a jagged or wrong edge, so steps should shrink near the black hole.
3. **This laptop has two GPUs.** Every measurement must record which one was used.
4. **Version 2 is the riskiest part of the schedule.** If the table is not working by midday on day 3, we ship version 1 with adaptive quality.
5. **The name and look come from a film.** Describe the project as "inspired by" *Interstellar*, and use no film images or music.

## 8. Decisions for the owner

All accepted. Test phone: Realme 12x 5G. The repository may be public.

1. Is A first, then B, the right order?
2. Is TypeScript acceptable?
3. Is GitHub Pages acceptable? On a free account the code must be public, which also suits a portfolio.
4. Is it fine not to adapt to connection speed, as explained in section 5?
5. Which phone will we test on?
