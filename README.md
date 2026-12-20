# How do you know?

An interactive walk through philosophical skepticism, made for the Hack Club Explorables Challenge.

You pick one thing you're sure of. The page keeps asking how you know it until you hit Agrippa's trilemma. Then three thought experiments try to take it away: Descartes's dream, Descartes's demon, and the brain in a vat. At the end you see which answer to skepticism you gave, and where your own answers pull against each other.

It takes about ten to twelve minutes. Along the way you run reality checks on a dream, let a demon change your arithmetic, send signals to a brain in a jar, raise your hands with G. E. Moore, try to tell a real apple from a wax one, and slide the stakes on DeRose's bank case.

## Run it

You need Node 20 or newer.

```
npm install
npm run dev -- --open
```

On a Mac you can also double click `Run How Do You Know.command`.

`npm run build` writes a static site to `dist/` that works from any folder or GitHub Pages.

## How it's made

- **The sky** is NASA's Deep Star Map 2020 (NASA Goddard Scientific Visualization Studio, from Gaia, Hipparcos and Tycho star data), a real map of the whole night sky. Your answers fly up into it and become a constellation (`src/space.ts`).
- **The room** is Descartes's study from Meditation I, rendered live in three.js. The layout was first blocked out in Blender (`blender/study.py`); the furniture is CC0 glTF models from Poly Haven, and the walls, floor and fireplace are built in code (`src/room.ts`).
- **The fire** is a ray-marched volume (`@wolffo/three-fire`, MIT) fed a colour ramp drawn in code, with sparks, glowing coals and a flickering light that casts real shadows. Moonlight comes through the window as a shaft with dust drifting in it.
- **Each chapter has its own effect** (`src/fx.ts`, `src/stage.ts`):
  - Sure: click the thing you're sure of in the room itself.
  - Reasons: your answers are written into the air as a chain; the ending you reach is acted out (an endless stream, a ring, or a pile).
  - Dream: the live room is rendered twice per frame, real and dream, split by a line you drag.
  - Demon: the fire goes out, objects burn away with an ember edge, the room turns into a boiling ink drawing, then into 42,000 points that spiral into one light.
  - Vat: the camera pulls out and the room is a diorama in a glass tank.
  - Result: a card you can save, made from a snapshot of the room.
- **Post-processing** uses `postprocessing` (god rays, bloom, film grain, AgX tone mapping) plus three custom effects.
- **Sound**: recorded interface sounds by Kenney (CC0), played with Howler.js; whooshes, swells, the fire, the vat hum and bubbles are designed in code with Tone.js (filtered noise and sine tones through a reverb). In the dream everything is filtered as if heard through water; in the vat it is bit-crushed.
- **Motion** is GSAP. Everything respects `prefers-reduced-motion`.

No AI generated images or audio are used anywhere. Code was written with AI assistance.

## Credits

Sky: Deep Star Maps 2020, NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia DR2: ESA/Gaia/DPAC. https://svs.gsfc.nasa.gov/4851

3D models and textures, all CC0, from [Poly Haven](https://polyhaven.com):
ArmChair_01, ClassicNightstand_01, GothicCabinet_01, book_encyclopedia_set_01, mantel_clock_01, marble_bust_01, brass_candleholders, brass_goblets, food_apple_01, fancy_picture_frame_01 (with its scanned landscape painting), antique_ceramic_vase_01, plastered_wall_04, old_wood_floor, large_sandstone_blocks_01, dark_wooden_planks, quatrefoil_jacquard_fabric.

Fonts: Tilt Warp and Atkinson Hyperlegible (both SIL Open Font License), via Fontsource.

Sounds: Interface Sounds by Kenney (www.kenney.nl), CC0, via the github.com/Calinou/kenney-interface-sounds mirror.

Libraries: three.js (MIT), postprocessing (Zlib), @wolffo/three-fire (MIT), troika-three-text (MIT), Howler.js (MIT), Tone.js (MIT), GSAP (Standard License), Vite (MIT).

Quotations from Descartes are from John Veitch's 1901 translation of the Meditations, which is in the public domain.

## Sources

- Sextus Empiricus, *Outlines of Pyrrhonism*, around 200 CE
- Diogenes Laertius, *Lives of the Eminent Philosophers*, book IX
- René Descartes, *Meditations on First Philosophy* (1641), trans. John Veitch (1901)
- Hilary Putnam, *Reason, Truth and History* (1981)
- G. E. Moore, "Proof of an External World" (1939)
- Fred Dretske, "Epistemic Operators" (1970)
- Robert Nozick, *Philosophical Explanations* (1981)
- Keith DeRose, "Solving the Skeptical Problem" (1995)
- David Lewis, "Elusive Knowledge" (1996)
