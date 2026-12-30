# Creation prompts

## Original brief

The text below preserves the user's game brief, including the model name they requested. The model name appears as requested in the brief. The project was built in ChatGPT with Codex.

```text
You are Astra 6.3 operating in the highest-reasoning, highest-persistence mode available to you. This is an entry for the Y Combinator × OpenAI “12 Days of Astra” competition. The goal is to produce the single most technically impressive, playable, and shareable browser-native 3D experience possible within the constraints of what Voyager provides.

Project: Lumen Veil

Core Concept
You are inside a vast, living membrane world. The environment is not static geometry. It is a set of interfering, memory-carrying fields called Veils. Players can capture, alter, and release motion and energy as traveling Veils. These Veils propagate, interfere with one another, and over time solidify, erode, or reorganize the world itself. Every action leaves a persistent, compounding trace. The world remembers and gradually transforms based on the history of every Veil that has passed through it.

The experience should feel like interacting with a living, light-based material that has memory. Structures grow, collapse, or reconfigure slowly and beautifully according to interference patterns. The player can shape long-term consequences rather than just immediate destruction or movement.

Visual & Atmospheric Direction
- Soft, volumetric, high-contrast lighting with strong subsurface scattering and caustic-like interference patterns.
- Geometry that feels grown rather than modeled: crystalline membranes, flowing light sheets, eroded stone, and translucent structures that solidify from pure light.
- Color palette driven by interference: cool blues and silvers shifting into warm golds and deep violets where fields overlap and stabilize.
- Camera work that is cinematic by default — smooth, weighty, and readable at all times. The 60–90 second trailer must feel like a short film, not a tech demo.
- High material fidelity: visible light transport through the Veils, subtle internal structure, and clear visual language for “this structure is still soft / this is solidifying / this has fully crystallized.”

Technical Ambition
Use Voyager and every capability available through it (cloud GPUs, rendering, simulation, asset generation, etc.) to precompute, bake, or accelerate anything that would be too expensive at runtime. The final playable experience must run entirely in the browser with no ongoing cloud dependency. Aim for the highest technical density that still remains immediately playable and shareable.

Key systems to realize (you may deepen or restructure these as you see fit):
- Persistent field simulation that carries history and produces gradual solidification / erosion.
- Player ability to capture local motion or energy and re-emit it as a traveling Veil with altered properties.
- Long-term world reorganization driven by accumulated interference (structures that only appear after multiple overlapping Veils have passed).
- Beautiful, readable visualization of field state at every scale (macro landscape + close-up membrane detail).
- A complete, polished playable loop that demonstrates the mechanic within the first 30–60 seconds and continues to reward longer sessions with visible world change.

Delivery Requirements
- Fully playable browser experience (desktop-first, but consider mobile where reasonable).
- 60–90 second cinematic trailer that showcases the visual quality and the core Veil mechanic.
- Complete open-source repository at [https://github.com/ntvrli-app/lumen-veil](https://github.com/ntvrli-app/lumen-veil)
 - Full source
 - The exact prompt(s) used
 - Clear README with how to run, controls, and technical notes
 - Agent trace / reasoning summary if available
- Hosted on Cloudflare (Workers / Pages or equivalent) so the experience is immediately playable from a public URL.
- All heavy precomputation or baking done via Voyager; the runtime build must be self-contained.

Process
Operate with maximum persistence and reasoning. Plan thoroughly, then execute. Prefer elegant, robust systems over surface-level polish. If a better architecture, visual approach, or mechanic emerges during development that still serves the core idea of persistent, interfering, memory-carrying fields that reorganize the world, pursue it. Document key decisions in the README.

Begin now. Produce the highest-level result you are capable of for this competition.
```

## Follow-up prompts

```text
whats your thoughts ?
```

```text
dp the enhancements and when you confident in it, submit
```

The resulting release adds a larger sense of scale, refracting crystal, schools of rays, a final flight and new camera choreography. See [TRACE.md](TRACE.md) for the implementation record.

## Trailer music

The original instrumental was generated with Sound. The exact request was

```json
{
  "seconds": 72,
  "caption": {
    "description": "An original instrumental cinematic score for Lumen Veil, a magical underwater-like three-dimensional world of crystalline membranes. Intimate expansive, strikingly beautiful sound design with a very quiet beginning, enormous emotional lift and an actual ending. Opens alone with distant glass harmonics over a deep warm airy drone, then soft felt piano notes echo in space. At 14 seconds a slow soft heartbeat of rounded bass and delicate ticking enters. At 27 seconds introduce flowing bright rippling plucked textures with a rising string ensemble; a brief moment of breath at 40 seconds before a big surge of rich swelling bowed strings and low drums, luminous shimmering glass and wide synth at 49 seconds. Hopeful awe, no menace. Glorious resolved chord at 62 seconds, tail fades to silence by 72 seconds. Spacious, polished wide stereo and full dynamic range. No vocals, no dialogue or speech.",
    "genres": [
      "cinematic",
      "ambient",
      "neoclassical"
    ]
  }
}
```

The score is edited together with the game's own sound effects in [tools/mix.py](tools/mix.py). Geometry, lighting, animation, caustics and synthesis are defined in code.
