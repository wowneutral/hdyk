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

- **The sky** is NASA's Deep Star Map 2020, a real map of the whole night sky. Your answers fly up into it and become a constellation (`src/space.ts`).
- **The room** is Descartes's study from Meditation I, rendered live in three.js. The furniture, clocks, lamp and plant are scanned CC0 models from Poly Haven; the walls, panelling, beams and curtains are built in code (`src/room.ts`, `src/roomx.ts`). The pocket watch and the grandfather clock show your real local time. Daylight and rain use two real sky photographs, and the window glass has its own shader for drops that run down and bend the view.
- **The fire** is a ray-marched volume (`@wolffo/three-fire`) with sparks, coals and a flickering light.
- **The lab** (`src/vat.ts`) is a desk of real scanned props under one lamp. The brain is not sculpted: it is the FreeSurfer `fsaverage` cortex, an average of MRI scans of real brains. The television shows the room live, rendered to a texture every frame.
- **The glass hands** (`src/hands.ts`) are the open WebXR hand model with every finger joint free, drawn as clear glass that bends the sky behind it.
- **Effects** (`src/fx.ts`): a split screen for the dream test, a dream filter, an ink drawing pass, burn-away edges on the furniture, 42,000 points that collapse into one light, and a scan and tear for the vat.
- **Music** (`src/score.ts`) is played live by code on recordings of a real orchestra and a real church pipe organ: violin and cello sections (held, short and tremolo), double bass, French horn, trombone, tuba, bass drum, a giant drum, a gong, piano and harp. Each chapter has a small set of rules that picks notes and decides when to play them, timed on the audio clock. Swells into scene changes are real sounds played backwards. The galaxy is a map-accurate picture of the Milky Way, split into layers for depth, with stars placed by reading its brightness.
- **Sounds** are recordings: Kenney's CC0 packs for pages, clicks, doors and machines, and a public-domain recording of rain on a window. Only the fire's crackle is made from noise in code.
- **Motion** is GSAP. Everything respects `prefers-reduced-motion`.

No AI generated images are used. The recordings are real instruments, but the rules that arrange them into music were written with an AI assistant, and so was most of the code.

## Credits

Sky: Deep Star Maps 2020, NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia DR2: ESA/Gaia/DPAC. https://svs.gsfc.nasa.gov/4851

Galaxy: [Artist's impression of the Milky Way](https://www.eso.org/public/images/eso1339g/), NASA/JPL-Caltech/ESO/R. Hurt, CC BY 4.0, resized and layered.

3D models, textures and HDRIs, all CC0, from [Poly Haven](https://polyhaven.com):
ArmChair_01, ClassicNightstand_01, GothicCabinet_01, Rockingchair_01, side_table_01, book_encyclopedia_set_01, marble_bust_01, brass_candleholders, brass_goblets, wooden_candlestick, food_apple_01, fancy_picture_frame_01, fancy_picture_frame_02, ornate_mirror_01, antique_ceramic_vase_01, vintage_grandfather_clock_01, vintage_pocket_watch, vintage_oil_lamp, round_spectacles, potted_plant_01, wicker_basket_01, Television_01, metal_office_desk, metal_stool_01, metal_tool_chest, worn_metal_rack, desk_lamp_arm_01, hanging_industrial_lamp, vintage_microscope, vintage_radio_transceiver, vintage_spacecraft_instrument; textures plastered_wall_04, old_wood_floor, large_sandstone_blocks_01, dark_wooden_planks, quatrefoil_jacquard_fabric, velour_velvet, concrete_floor_worn_001; HDRIs fireplace, abandoned_workshop_02, kloofendal_48d_partly_cloudy_puresky, kloofendal_overcast_puresky.

Brain: the `fsaverage6` cortical surface from FreeSurfer (Laboratory for Computational Neuroimaging, Martinos Center, Massachusetts General Hospital), fetched with nilearn and used under the FreeSurfer Software License.

Hands: the generic hand models from the WebXR Input Profiles project (`@webxr-input-profiles/assets`, MIT).

Orchestra samples: [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios, CC0; its pipe organ (the Rode church organ) was sampled by Simon Dalzell of Ivy Audio. Piano and harp samples: [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments) by Nicholaus P. Brosowsky, CC BY 3.0. All trimmed and re-encoded.

Sounds: Interface Sounds, RPG Audio, Impact Sounds and Sci-fi Sounds by Kenney (www.kenney.nl), CC0. Rain: "Rain against the window", Wikimedia Commons, public domain.

Fonts: Tilt Warp, Atkinson Hyperlegible and IM Fell English (all SIL Open Font License), via Fontsource.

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
