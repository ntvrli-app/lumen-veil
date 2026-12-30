![Lumen Veil, a suspended blue prism above a field of gold](art/cover.jpg)

# Lumen Veil

**[Enter the world](https://lumen-veil.taahirbhamjee.workers.dev/)** · [Original prompts](PROMPTS.md) · [Build and test record](TRACE.md) · [MIT license](LICENSE)

Every wave changes the surface the next one will travel through. A held gesture gathers motion. Releasing sends a circular front across the basin. When waves meet, they may leave enough material to grow a forest of crystal. Reverse their polarity and the forest slowly dissolves.

Choose **Watch trailer** on the title screen to see a 72-second in-engine film. It uses an isolated field and leaves your world untouched.

## First minute

1. **Awakening** — Hold a glowing diamond for about a second, then release. Repeat on the same spot until crystal grows. Awaken all three seeds.
2. **Reversal** — The field switches to violet. Cast at each crystal until its seed cools. If a place has accumulated many layers, it can take more than one cast.
3. **Resonance** — Drag from one seed to a different one. Two fronts leave together. Wait for the bridge between them to light, then complete the other two sides.

The last link calls a giant ray out of the prism. Touch the field to take control during its flight. The camera stays put if your device requests reduced motion.

![A giant blue ray crosses the canopy during the last link](art/flight.jpg)

The basin stays open after the last link. Grow neighbouring islands beyond the original triangle. When the material between them becomes strong enough, new veils span the gap. Cut through a span with an eroding wave to watch it recede. Watch the rays underneath. When you make new crystal, they settle over it. Violet scars drive them away.

![A reversal wave erodes the crystal basin](art/erosion.jpg)

## Controls

| Action | Mouse or touch | Keyboard |
| --- | --- | --- |
| Capture and cast | Hold and release | Hold 1, 2 or 3, then release. Space repeats at the selected seed |
| Carry a pulse | Drag before releasing | Hold one number and tap a second to link those seeds |
| Grow or erode | Polarity button | Q |
| Orbit and tilt | Right drag, Shift-drag or two fingers | |
| Zoom | Wheel or pinch | |
| Pan / recenter | Crosshair button to recenter | WASD / R |
| Save an image without the HUD | Camera button | P |
| Guide / sound / pause | Upper-right controls | H / M / Esc |
| Copy a landscape or reset | Pause menu | Esc, then Tab to choose |

**Local history.** The browser stores the current field, erosion scars, waves in flight and chapter progress under `lv.field.1` in local storage. Clearing site data removes this checkpoint. No account is required.

**Shared worlds.** Choose **Copy world link** in the pause menu. The URL fragment carries a simplified 32 × 32 landscape with four bits each for memory and solidity. Visitors start in free play. **Return to my world** in the pause menu takes them back to their own field. Their private checkpoint is protected. A link omits the original cast history, transient motion and fine surface detail. Your image export captures the current view.

## Run locally

Use a browser with WebGL 2 and hardware acceleration. Python 3 is sufficient to serve the game. There are no runtime packages to install.

```sh
git clone https://github.com/ntvrli-app/lumen-veil.git
cd lumen-veil
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [localhost:8080](http://127.0.0.1:8080/). The static server supplies ES modules, a baked WebP and the optional trailer mix. The running simulation and all player actions stay on the device. Load the site over HTTP, as browsers restrict ES modules opened from disk.

Run the simulation suite with Node.js 22 or newer.

```sh
node --test tests/*.mjs
```

An optional browser smoke test uses Playwright for Python. Start the static server first.

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
python3 tests/browser.py
```

## How the field works

- **[Simulation](src/field.js)** — A 64 × 64 metre lattice holds six 128 × 128 floating-point channels. An active packet evaluates a signed carrier under a compact envelope. The cross term `(sum h)² − sum(h²)` isolates interaction between simultaneous waves. A warped distance field bends the fronts. Capture drains a local aperture and transfers its phase and energy to a new packet. Charge controls speed, width and deposited dose.
- **[Memory](src/journey.js)** — Accumulated dose begins to harden above 0.48. A smooth transition reaches the full target at 0.72. Separate growth and erosion rates make the mesh respond over time. Reversed waves leave scars that slow later regrowth. During the link challenge a meeting with sufficient midpoint memory nucleates a narrow filament and a secondary wave.
- **[Reorganisation](src/reef.js)** — Free play samples potential spans over a lattice of anchors. The weakest section limits each connection. A degree limit keeps the canopy sparse. The result can be rebuilt from a saved field.
- **[Rays](src/life.js)** — Four schools of three sample crystal, memory and erosion on a two-metre grid. Each school favours an open feeding ground. Individual rays align, bank, dodge wave fronts and rise above crystal. The habitat persists. The rays find it again when you return. This keeps their behaviour tied to the world without adding movement data to a shared link.
- **[Geometry](src/geometry.js) and [light](src/shaders.js)** — A displaced surface, split hexagonal prisms, curved sheets and point sprites share the same field texture. The four GPU channels encode signed displacement, energy, memory and solidity. Facets inherit growth at their root so individual vertices cannot tear a crystal apart. The renderer copies the valley before drawing crystals. Separate red, green and blue sample offsets, angle-dependent absorption and internal striations give a facet the colour of its surroundings. Depth-tested light sheets, procedural scattering, a caustic tile and two bloom scales complete the effect. This is a real-time artistic lighting model.
- **[Runtime](src/render.js)** — WebGL 2 with no engine dependency. The renderer caps pixel count and adjusts resolution with frame time. [Web Audio](src/sound.js) synthesizes wind, inharmonic glass and impacts after a gesture. The stereo film mix loads only when requested.

## Film and bake

The [shot list](src/film.js) drives both the browser film and the standalone master. We used Voyager L4 machines to bake the tile and render the film at 2560 × 1440. Eleven curved camera moves follow the first crest, focus on the rising facets and pull up over the final flight. The browser uses WebGL. The export path passes the same meshes, field bytes and GLSL to an EGL renderer at a fixed 24 fps. The master adds a typeset closing card and a denser water mesh. The film choreographs several simultaneous waves for its finale. The interactive game gives the player control of timing.

To reproduce the offline build on an EGL-capable machine with Node.js, Python, FFmpeg with libx264, and DejaVu fonts, run the following from the project root.

```sh
python3 -m pip install numpy pillow moderngl glcontext
python3 tools/bake.py
node tools/frames.mjs 24
python3 tools/render.py --width 2560 --height 1440 --out build/Lumen-Veil-1440p.mp4
```

The baked 256² tile is included. The [512² reference](art/caustics.png) stores normalized irradiance. The bake integrates 16,777,216 refracted samples and checks conservation of flux before encoding. A procedural fallback keeps the surface visible if the WebP cannot decode.

The complete stereo mix is included as `score.m4a`. [The mix script](tools/mix.py) documents the sound design and mastering process for a separately supplied 72-second source WAV. The original generation request is in [PROMPTS.md](PROMPTS.md). The mix is sufficient to reproduce the movie without any generation service.

## Hosting

The root document, style sheet, mark, `src/`, `art/cover.jpg`, `caustics.webp` and `score.m4a` can be served by any static host. For the deployed Cloudflare Worker, run `node tools/worker.mjs` to write `build/worker.mjs` and `build/score.m4a`. Upload the former as the main ES module and the latter as a data module named `score.m4a`. The Worker handles audio byte ranges. No secrets, databases or running GPU are required.

Created by NTVRLI World for Astra Games. [MIT](LICENSE).
