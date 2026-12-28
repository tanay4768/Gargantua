# Intent: Gargantua, a real-time black hole in the browser

Status: ACCEPTED 2026-12-27, amended 2026-12-28: planets and drifting smoke added at the owner's request
Owner: Tanay

Items marked **[assumed]** were proposed by Claude, not stated by the owner. They were accepted with this document and can still be changed later.

## Problem

I want to learn engineering with AI, not just code generation: deciding what to build, weighing trade-offs, and proving that the result works. I need one finished project that shows this publicly.

## Who it is for

- **Me:** to learn the process and be able to explain every major decision.
- **People on LinkedIn, including recruiters and engineers:** they open a link, probably on a phone **[assumed]**, and may leave if it is slow.

## What we are building

A web page showing a realistic black hole inspired by Gargantua from *Interstellar*. Visitors can move around it and view it from different angles. The bending of light comes from real physics, not a painted effect.

## Visual direction

A deliberate middle ground between the film and the physics:

- **From physics, kept accurate:** how light bends, and the shape of the shadow and disk that results
- **From the film:** warm colors, a soft glow and a cinematic feel
- **Blended:** one side of the disk is visibly brighter, as physics predicts, but toned down so the other side does not go dark

The brighter side is a visual clue that the disk is moving at extreme speed. Every departure from the physics is written down with its reason.

## Milestones

### Version 1: the black hole

- Black hole shadow, glowing accretion disk, and background stars distorted by gravity
- The far side of the disk appears bent over and under the shadow
- The disk breaks into drifting smoke toward its outer edge
- A planet and a smaller body orbit the black hole, and their light bends too
- Camera can orbit and zoom, with mouse and touch **[assumed]**
- Built with WebGL and Three.js

### Version 2: optimization

- Less calculation on the visitor's device
- Quality adapts automatically to screen size, device capability and connection, without asking the visitor

### Version 3: spinning black hole (later, outside the three days)

- Add spin, which makes the shadow lopsided and needs harder math

## Success criteria

- [ ] Recognizable as a Gargantua-style black hole without a caption
- [ ] Light bending is checked against known physics results, not only judged by eye **[assumed]**
- [ ] 60 fps at 1080p on integrated laptop graphics (test device: Intel Iris Xe), after version 2. Lowering the internal resolution is allowed.
- [ ] 30 fps on a mid-range phone, after version 2 **[assumed]**
- [ ] First image within 3 seconds on a 4G connection **[assumed]**
- [ ] Before-and-after performance measurements exist for version 2 **[assumed]**
- [ ] I can explain how it works and why we chose this approach

## Constraints

- Two to three days in total for versions 1 and 2
- Non-spinning black hole for versions 1 and 2. The disk still rotates and the camera still moves.
- WebGL and Three.js
- No questions or settings required from the visitor

## Out of scope for now [assumed]

- Flying into the black hole
- Spacecraft, sound or a story
- VR
- Accounts, a backend or analytics

## Open questions

1. **Where will it be hosted?** The LinkedIn post needs a public link.
2. **How strong should the brightness difference be?** Decide by comparing versions on screen during the build.

## Risks

- The physics could use up the whole schedule. Version 1 must be shippable on its own.
- Calculating light paths for every pixel may be too slow on phones until version 2.
- Browsers reveal little about device hardware, so adapting to "specs" may mean measuring actual speed instead.
