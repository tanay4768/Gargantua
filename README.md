# Gargantua

A black hole you can fly around in your browser. Every pixel follows a ray of light as gravity bends it, in real time, on laptops and phones.

![A black hole with a glowing disk. Gravity bends light from the far side of the disk into an arch above the shadow.](docs/opening.jpg)

The disk is flat. The arch above the shadow is the far side of that same disk: its light is bent over the top of the black hole on its way to you.

## Run it

You need [Node.js](https://nodejs.org) (tested with version 22) and a browser with WebGL 2.

```sh
git clone https://github.com/tanay4768/Gargantua.git
cd Gargantua
npm install
npm run dev
```

Open the address it prints. Drag or swipe to look around, and scroll or pinch to zoom.

| Add to the address | What it does |
|---|---|
| `?tune` | Shows the frame rate and controls for the look |
| `?bench` | Measures how long each part of the picture takes |

## What is real and what is not

| Calculated from physics | Chosen for looks |
|---|---|
| How light bends around a black hole that does not spin | The glow, which imitates a camera lens |
| The size of the shadow | The smoke, a moving pattern rather than simulated gas |
| How fast the gas orbits at each distance | The temperature: real gas would be far hotter and look blue-white |
| Why one side is brighter: that gas is moving toward you | How much brighter: 80% strength, so the far side stays visible |

The full list is in [spec.md](spec.md).

![The same black hole from closer and higher up, with streaks of gas around the disk.](docs/close.jpg)

## How it works

**A small equation.** Around a black hole that does not spin, each ray stays in a flat plane. Its path is `u'' = 1.5u² - u`, where `u` is 1 divided by the distance. Following the ray by angle instead of by distance took 13 steps on average instead of 91, and was more accurate.

**It adapts to your device.** The page times its own frames. If they are too slow, it lowers the resolution. When there is time to spare, it carefully tries a sharper picture again.

**The smoke is made once.** The pattern is drawn at startup and stored on the graphics chip, so there are no images to download.

## Speed

| Device | Result |
|---|---|
| Laptop, Intel Iris Xe, 1920 × 1080 | 12.5 ms per frame at full resolution. 60 fps allows 16.7 ms |
| Phone, Realme 12x 5G | 56 fps at 60% resolution (one reading) |

[measurements.md](measurements.md) has every result, including the ideas that did not work.

## How it is tested

- The shadow is measured in the finished picture and compared with the exact formula. It is right to within one pixel.
- A separate, more careful calculation checks where rays meet the disk. Out of 19,200 rays, all but one agree on whether they hit it.
- The adaptive quality is tested on simulated fast, slow, 4K and 120 Hz devices.

```sh
npm test              # physics and adaptive quality
npm run test:render   # the real picture; needs Microsoft Edge
```

Tests were not enough. All of them passed while the disk was invisible on a real phone, because phones may calculate with 16-bit numbers unless told otherwise. That is now fixed and has its own test.

## Built with AI, one decision at a time

I built this with Claude Code to learn AI-assisted engineering. Claude wrote the code. I set the goals, approved each stage, chose the look and tested on my phone. The documents show how it went:

1. [intent.md](intent.md): what I wanted and why
2. [spec.md](spec.md): what to build, and where it departs from physics
3. [plan.md](plan.md): the steps, the risks and how to prove each part works
4. [measurements.md](measurements.md): what happened

## Not done yet

- A still picture for browsers without WebGL 2
- Slower disk motion for people who ask for reduced motion
- A black hole that spins, which needs harder equations

## Credits

The ingredients are not new. This project combines and measures them.

- Eric Bruneton, [Real-time High-Quality Rendering of Non-Rotating Black Holes](https://arxiv.org/abs/2010.08735)
- Oliver James, Eugénie von Tunzelmann, Paul Franklin and Kip S. Thorne, [Gravitational Lensing by Spinning Black Holes in Astrophysics, and in the Movie Interstellar](https://arxiv.org/abs/1502.03808)
- Krzysztof Narkowicz, [ACES filmic tone mapping curve](https://knarkowicz.wordpress.com/2016/01/06/aces-filmic-tone-mapping-curve/)
- [Three.js](https://threejs.org) and [Vite](https://vite.dev)

Inspired by the film *Interstellar*, and not connected with it.

## License

[MIT](LICENSE). You may use, change and share the code if you keep the copyright notice.
