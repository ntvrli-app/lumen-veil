# Implementation and verification record

**30 December 2026 · Lumen Veil · NTVRLI World**

This is a public engineering summary of the build, its decisions and the checks performed. The originating instructions and audio request are in [PROMPTS.md](PROMPTS.md).

## Production

1. Started with a public GitHub repository containing a placeholder README. Chose plain JavaScript modules and a custom WebGL 2 renderer so the playable build could work without a package server, game service or external runtime.
2. Split implementation into the field solver and journey tests, the Web Audio layer, the caustic bake and offline renderer, and the live renderer, controls and shot sequencing. Joined these through the four-channel field texture and a shared camera format.
3. Calibrated the solver around two held pulses. Automated checks compared simultaneous and separated fronts, opposite polarities, local energy transfer and checkpoints taken during propagation.
4. Reviewed the title scene, active wave, three-seed composition and mature crystal mesh in Chromium. Fixed a stretched-triangle artifact by sampling growth once per rooted prism. Reduced the light gain around the central lens. Added a portrait camera and two-finger orbit.
5. Checked the three chapters with a twelve-cast playthrough including a mid-link reload. Added a final free-play canopy controlled by the contact between islands. Fixed Escape immediately dismissing the native pause dialog and ensured links opened in the same tab reload the shared landscape.
6. Created the original instrumental with Sound, trimmed and retimed its quiet ending, then mixed it with the game's offline Web Audio sound effects. Measured the decoded mix at −17.2 LUFS and −1.3 dB true peak.
7. Baked the refractive tile on a Voyager cloud computer and exported the deterministic 72-second timeline. Rendered 1,728 frames on an NVIDIA L4 with the same shader library used in play. Verified H.264 at 1920 × 1080, 24 frames per second, and stereo AAC. Inspected frames extracted from the encoded movie at 4, 36 and 68 seconds. Verified the download against the machine's hash and released the computer.
8. Deployed a Cloudflare Worker. Compared the public files with their source bytes and checked partial audio retrieval. The game performs the simulation, save, sharing and rendering on the client.

## Version 1.1

1. Added a ringed world to the sky and refracted the visible landscape through the facets. The renderer reuses one colour copy of the scene each frame, avoiding a second landscape render.
2. Gave the light rays a habitat derived from surviving material and erosion. Their movement responds to the player's crests and changes the apparent scale of the valley. The last link triggers a skippable 8.5-second flight. The giant ray partially occludes the bright prism so that its wings stay legible.
3. Corrected missed input on the opening camera move, targeting of raised seeds and a small-screen overlap. Replaced the destructive reset in a shared visit with a way back to the visitor's own world. A guest cast and return left the saved checkpoint byte-for-byte unchanged.
4. Rebuilt the film with eleven curved shots and checked all 1,728 poses and the framing of 15 release cues. Used Voyager and EGL on an NVIDIA L4 to export the 72-second, 2560 × 1440 H.264 master at 24 fps with stereo AAC. Checked the download hash, inspected the encoded frames at 4, 36, 60.8 and 68 seconds and released the machine.

## Repeatable checks

| Check | Coverage |
| --- | --- |
| [Field](tests/field.mjs) | Texture orientation, capture, erosion, overlapping fronts, timing, in-flight persistence and crowded input |
| [Journey](tests/journey.mjs) | Seed targeting, all three stages, link direction and polarity, malformed checkpoints and shared copies |
| [Reef](tests/reef.mjs) | Growth, persistence and removal of spans outside the original triangle |
| [Life](tests/life.mjs) | Deterministic movement, crystal attraction, waves and avoidance of erosion |
| [Film](tests/film.mjs) | Camera validity, composition of the end card and release positions |
| [Browser](tests/browser.py) | Real WebGL, pointer input, guide, pause and saved-game reload |

The full keyboard workflow also ran with drawing stubbed to isolate input timing. Desktop and phone-size layouts were inspected in headless Chromium using software WebGL. Physical device frame rates and battery use were not measured. A real graphics processor is recommended.

## Master file

The full-quality movie is delivered separately. Its render inputs and finished soundtrack are included here.

| File | SHA-256 |
| --- | --- |
| Lumen-Veil-1440p.mp4 (1.1) | `29c8ed1205a614e926b50ff1dae12b505dd808d7343941442d25aac37197107e` |
| Lumen-Veil.mp4 (1.0) | `3bd866248ac0f5427d9ace315c68054aecf37a24b84e2fc3c504a8197b47cad3` |
| score.m4a | `73e5a3e27fd86f700ea3c2fc7b62124a90127a7d294d8d845a64cb0b00f042d3` |
| caustics.webp | `5d32f96c639c244459fc2b032d4d9a04cd4d6751fbd0c4f2d1cf2794dac63cd8` |

These hashes identify the delivered artifacts. Re-encoding on a different GPU or with a different codec version can change the output bytes.
