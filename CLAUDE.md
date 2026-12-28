# Gargantua

A real-time, non-spinning black hole in the browser. Read `intent.md`, `spec.md` and `plan.md` before changing anything.

## Commands

- `npm run dev`: start the local site
- `npm test`: physics and adaptive quality tests
- `npm run test:render`: measure the real picture in Edge
- `npm run build`: type check and build

## Conventions

- Distances are in `rs`, the event horizon radius, so `rs = 1`
- `src/physics/ray.ts` is the reference. The shader must match it, never the other way round
- Test against exact formulas, not only against our own code
- One optimization at a time, measured before and after in `measurements.md`
- Every speed measurement records the GPU name
- If the code departs from `plan.md`, update `plan.md` in the same commit
- Publishing needs the owner's explicit yes

## Things Claude gets wrong

- Forgetting the camera correction `sqrt(1 - 1/r)`. Without it the shadow is up to 11.5% too large at `r = 4`
- Assuming phones calculate like desktops. Without `precision highp int` the disk vanished on a Mali GPU while every desktop test passed
- Treating filtered test output as a pass. Check the exit code, and do not commit until the tests have really run
