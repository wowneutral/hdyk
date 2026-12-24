# How do you know?

![The sun coming up over the sea](docs/sunrise.jpg)

**[Play it: hdyk.pages.dev](https://hdyk.pages.dev)**

Okay, so pick one thing you're absolutely sure of. This keeps asking how you know, until you run out of reasons.

Then five famous thought experiments try to take it away from you: Plato's cave, Descartes's dream, Descartes's demon, Hume's sunrise, and the brain in a vat. At the end you see which answer to the skeptic you ended up with, and where your own answers don't fit together.

It takes about fifteen minutes. Turn your sound on. I made it for the Hack Club Explorables Challenge.

| | |
|---|---|
| ![The Pillars of Creation behind the Cosmic Cliffs](docs/pillars.jpg) | ![A galaxy from just above it](docs/galaxy.jpg) |
| ![The sun up close](docs/sun.jpg) | ![Mountains sticking out of the fog](docs/mountains.jpg) |
| ![Two hands held up to the light](docs/hands.jpg) | ![The ladder at the end](docs/ladder.jpg) |

## Why I made it

I do Lincoln Douglas debate, and I got really into skepticism there. Everybody else is weighing extinction or AI, and the skeptic just goes, okay, but what's an obligation? When you actually sit down with somebody and walk them through it, they start thinking about this stuff in a different way. That's what I want this to do.

There's a ladder at the end with the story of how I got into it. I also wrote [a paper](https://philarchive.org/rec/SETTOQ) about it.

## What you do in it

- Turn a shadow until it means something, then walk out of the cave
- Run reality checks to figure out if you're dreaming
- Let a demon mess with your math
- Wait through 1,826,213 mornings for one that might not come
- Send signals to a brain in a jar
- Raise your hands to prove the outside world exists
- Climb a ladder and break every rung

## The music

All the music is by [Scott Buckley](https://www.scottbuckley.com.au), and it carries a lot of this. There are fifteen of his pieces in here. The big moments run on the music's own clock, so when the drums hit, the picture cuts. When you hold the screen and the days fly by, every sunrise lands on a beat. And at the end of the sunrise part, right where the strings are supposed to open up, everything goes quiet.

## Run it

You need [Node](https://nodejs.org) 20 or newer.

```
npm install
npm run dev -- --open
```

On a Mac you can just double click `Run How Do You Know.command`. `npm run build` puts the finished site in `dist/`.

## What it's built with

- [TypeScript](https://www.typescriptlang.org) and [Vite](https://vite.dev)
- [three.js](https://threejs.org) and WebGL 2 for the 3D
- [postprocessing](https://github.com/pmndrs/postprocessing) for the glow, and [troika-three-text](https://github.com/protectwise/troika/tree/main/packages/troika-three-text) for the words in space
- [GSAP](https://gsap.com) for the movement, and the Web Audio API for the sound
- [Blender](https://www.blender.org) and Python for the light in the rooms and the cave

The buttons, menus and layout aren't from a UI kit. They're just CSS in `src/style.css`.

no AI images, music or sounds!!!

## What's made for this, and what's real

**Made for this**

- **The sunrises** (`src/dawn.ts`). No footage. The page works out the colour of the sky, the clouds and the waves for every pixel. There's a coast, a lake, dunes, a city, mountains, and one from above the clouds.
- **The wall of mornings** (`src/reel.ts`). All 1,826,213 of them. It isn't stored anywhere, the page figures out which morning each pixel is looking at.
- **The black hole** (`src/hole.ts`). It follows every ray of light as it bends, which is why you can see the back of the disc over the top.
- **The cave** (`src/cave.ts`). The thing making the shadows is one object that looks like a bird, a tree or a person depending on how you turn it.
- **The study and the lab** (`src/room.ts`, `src/vat.ts`). The walls, floor, fireplace and windows are built in code, and the furniture is scanned. The clocks show your real time.
- **The fire** (`src/flame.ts`). It's a gas simulation, saved as a loop.
- **The ladder** (`src/ladder.ts`). Every rung is already broken before you step on it. The pieces just fit together so well you can't tell.
- **The first screen** (`src/eclipse.ts`), **the smoke and dust** (`src/air.ts`), and **the embers** (`src/words.ts`).

**Real, from other people**

- The sun is actual NASA footage.
- The stars are a real map of the night sky.
- The galaxy, the pillars and the cliffs are real telescope photos, cut apart and given depth so the camera can fly through them.
- The brain is from an MRI scan of a real brain.
- The map on the wall is from 1641, and the rug is a real one from the Met.

It also keeps an eye on how fast your computer is and draws less if it's struggling (`src/pace.ts`), and phones get their own smaller pictures (`src/pictures.ts`). If you close it, it remembers where you were.

## Credits

None of this works without these people.

**Music:** [Scott Buckley](https://www.scottbuckley.com.au), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): [Titan](https://www.scottbuckley.com.au/library/titan), [Adrift Among Infinite Stars](https://www.scottbuckley.com.au/library/adrift-among-infinite-stars), [Shadows and Dust](https://www.scottbuckley.com.au/library/shadows-and-dust), [Passage of Time](https://www.scottbuckley.com.au/library/passage-of-time), [Midvinter](https://www.scottbuckley.com.au/library/midvinter), [Reverie](https://www.scottbuckley.com.au/library/reverie), [Monomyth: The Encounter](https://www.scottbuckley.com.au/library/), [Time and Space](https://www.scottbuckley.com.au/library/time-and-space), [Aurora](https://www.scottbuckley.com.au/library/aurora), [Hymn to the Dawn](https://www.scottbuckley.com.au/library/hymn-to-the-dawn), [Race the Sun](https://www.scottbuckley.com.au/library/race-the-sun), [Uprising](https://www.scottbuckley.com.au/library/uprising), [Decoherence](https://www.scottbuckley.com.au/library/decoherence), [Stars in Her Skies](https://www.scottbuckley.com.au/library/stars-in-her-skies), [Last and First Light](https://www.scottbuckley.com.au/library/last-and-first-light). Cut to length, joined and compressed for this page.

**The sun:** NASA's [Solar Dynamics Observatory](https://sdo.gsfc.nasa.gov), 19 July and 31 August 2012. Courtesy of NASA/SDO and the AIA, EVE, and HMI science teams, by way of [Helioviewer.org](https://helioviewer.org).

**The stars:** [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851), NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia DR2: ESA/Gaia/DPAC.

**The moon:** [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720), NASA's Scientific Visualization Studio, from Lunar Reconnaissance Orbiter photographs.

**The galaxy:** [Messier 83](https://www.eso.org/public/images/eso0825a/), ESO, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). **The pillars:** [the Pillars of Creation](https://esahubble.org/images/heic1501a/), NASA, ESA/Hubble and the Hubble Heritage Team, CC BY 4.0. **The cliffs:** [the Cosmic Cliffs](https://esawebb.org/images/weic2205a/), NASA, ESA, CSA, and STScI, CC BY 4.0. All three were cut out, had their stars removed, and were given depth.

**The sky in the sunrises:** the page draws it, using the method from Sébastien Hillaire's paper, [A Scalable and Production Ready Sky and Atmosphere Rendering Technique](https://diglib.eg.org/handle/10.1111/cgf14050) (2020).

**The brain:** [7 Tesla MRI of the ex vivo human brain at 100 micron resolution](https://openneuro.org/datasets/ds002179), Edlow and others, 2019, CC0. The colour and blood vessels were added.

**The hands:** from the [Human Base Meshes](https://www.blender.org/download/demo-files/) by the Blender Studio, CC0. The second one is the same hand, flipped. The sky behind them is from [Close Up Shot of a Human's Hand](https://www.pexels.com/video/close-up-shot-of-a-human-s-hand-8928261/) by SHVETS production, under the [Pexels licence](https://www.pexels.com/license/).

**The map:** Henricus Hondius, [Nova totius terrarum orbis geographica ac hydrographica tabula](https://www.loc.gov/item/2017585792/), Amsterdam, 1641. Library of Congress, Geography and Map Division. Public domain.

**The rug:** ["Star Ushak" carpet](https://www.metmuseum.org/art/collection/search/445364), 16th to 17th century. The Metropolitan Museum of Art, open access (CC0). Straightened from the museum's photo.

**Sounds:**

- Fire, campfire, cave, clock, wind and water by Joseph Sardin, [BigSoundBank](https://bigsoundbank.com), CC0
- Orchestra hits and bells from [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios, CC0
- Harp from [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments) by Nicholaus P. Brosowsky, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)
- Pages, cloth, doors, machines and breaking wood by [Kenney](https://kenney.nl), CC0
- Rain: [Rain against the window](https://commons.wikimedia.org/wiki/File:Rain_against_the_window.ogg), Wikimedia Commons, public domain

All of them were trimmed and compressed.

**Fonts:** [Jost](https://fontsource.org/fonts/jost), and [IM Fell English](https://fontsource.org/fonts/im-fell-english) for the page on Descartes's desk. Both are under the SIL Open Font License, through Fontsource.

**Code from other repos:** [three.js](https://github.com/mrdoob/three.js) (MIT), [postprocessing](https://github.com/pmndrs/postprocessing) (Zlib), [troika-three-text](https://github.com/protectwise/troika) (MIT), [GSAP](https://github.com/greensock/GSAP) ([its own free license](https://gsap.com/standard-license)), [Vite](https://github.com/vitejs/vite) (MIT), [TypeScript](https://github.com/microsoft/TypeScript) (Apache 2.0). The phone pictures were packed with Arm's [astcenc](https://github.com/ARM-software/astc-encoder) (Apache 2.0).

**Furniture, textures and skies:** all from [Poly Haven](https://polyhaven.com), CC0.

<details>
<summary>Every single one, with links</summary>

Models: [ArmChair_01](https://polyhaven.com/a/ArmChair_01), [ClassicNightstand_01](https://polyhaven.com/a/ClassicNightstand_01), [GothicCabinet_01](https://polyhaven.com/a/GothicCabinet_01), [Rockingchair_01](https://polyhaven.com/a/Rockingchair_01), [side_table_01](https://polyhaven.com/a/side_table_01), [book_encyclopedia_set_01](https://polyhaven.com/a/book_encyclopedia_set_01), [marble_bust_01](https://polyhaven.com/a/marble_bust_01), [brass_candleholders](https://polyhaven.com/a/brass_candleholders), [brass_goblets](https://polyhaven.com/a/brass_goblets), [wooden_candlestick](https://polyhaven.com/a/wooden_candlestick), [food_apple_01](https://polyhaven.com/a/food_apple_01), [fancy_picture_frame_02](https://polyhaven.com/a/fancy_picture_frame_02), [ornate_mirror_01](https://polyhaven.com/a/ornate_mirror_01), [antique_ceramic_vase_01](https://polyhaven.com/a/antique_ceramic_vase_01), [vintage_grandfather_clock_01](https://polyhaven.com/a/vintage_grandfather_clock_01), [vintage_pocket_watch](https://polyhaven.com/a/vintage_pocket_watch), [vintage_oil_lamp](https://polyhaven.com/a/vintage_oil_lamp), [round_spectacles](https://polyhaven.com/a/round_spectacles), [potted_plant_01](https://polyhaven.com/a/potted_plant_01), [wicker_basket_01](https://polyhaven.com/a/wicker_basket_01), [Television_01](https://polyhaven.com/a/Television_01), [metal_office_desk](https://polyhaven.com/a/metal_office_desk), [metal_stool_01](https://polyhaven.com/a/metal_stool_01), [metal_tool_chest](https://polyhaven.com/a/metal_tool_chest), [metal_trash_can](https://polyhaven.com/a/metal_trash_can), [worn_metal_rack](https://polyhaven.com/a/worn_metal_rack), [desk_lamp_arm_01](https://polyhaven.com/a/desk_lamp_arm_01), [hanging_industrial_lamp](https://polyhaven.com/a/hanging_industrial_lamp), [industrial_wall_lamp](https://polyhaven.com/a/industrial_wall_lamp), [vintage_microscope](https://polyhaven.com/a/vintage_microscope), [vintage_spacecraft_instrument](https://polyhaven.com/a/vintage_spacecraft_instrument), [power_box_01](https://polyhaven.com/a/power_box_01), [utility_box_02](https://polyhaven.com/a/utility_box_02), [wall_clock](https://polyhaven.com/a/wall_clock), [clipboard](https://polyhaven.com/a/clipboard).

Textures: [wood_table_worn](https://polyhaven.com/a/wood_table_worn), [fine_grained_wood](https://polyhaven.com/a/fine_grained_wood), [rough_wood](https://polyhaven.com/a/rough_wood), [white_plaster_02](https://polyhaven.com/a/white_plaster_02), [marble_01](https://polyhaven.com/a/marble_01), [castle_brick_02_red](https://polyhaven.com/a/castle_brick_02_red), [pine_bark](https://polyhaven.com/a/pine_bark), [velour_velvet](https://polyhaven.com/a/velour_velvet), [poly_wool_herringbone](https://polyhaven.com/a/poly_wool_herringbone), [rock_face_03](https://polyhaven.com/a/rock_face_03), [rock_wall_03](https://polyhaven.com/a/rock_wall_03), [concrete_floor_worn_001](https://polyhaven.com/a/concrete_floor_worn_001). The limestone is made from marble_01, and the ladder's wood is rough_wood.

Skies: [table_mountain_1](https://polyhaven.com/a/table_mountain_1), [kloofendal_48d_partly_cloudy_puresky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky), [kloofendal_overcast_puresky](https://polyhaven.com/a/kloofendal_overcast_puresky).

</details>

**Quotes:** Descartes from John Veitch's translation (1901), Plato from Benjamin Jowett's, and Hume in his own words. All public domain.

## What I read

- Plato, *Republic*, book VII, around 375 BC, trans. Benjamin Jowett
- Sextus Empiricus, *Outlines of Pyrrhonism*, around 200 CE
- Diogenes Laertius, *Lives of the Eminent Philosophers*, book IX
- René Descartes, *Meditations on First Philosophy* (1641), trans. John Veitch (1901)
- David Hume, *An Enquiry Concerning Human Understanding* (1748), sections IV and V
- Pierre-Simon Laplace, *A Philosophical Essay on Probabilities* (1814), trans. F. W. Truscott and F. L. Emory (1902)
- Bertrand Russell, *The Problems of Philosophy* (1912), chapter VI
- Hilary Putnam, *Reason, Truth and History* (1981)
- G. E. Moore, "Proof of an External World" (1939)
- Fred Dretske, "Epistemic Operators" (1970)
- Robert Nozick, *Philosophical Explanations* (1981)
- Keith DeRose, "Solving the Skeptical Problem" (1995)
- David Lewis, "Elusive Knowledge" (1996)
- Fritz Mauthner, *Beiträge zu einer Kritik der Sprache* (1901 to 1902)
- Ludwig Wittgenstein, *Tractatus Logico-Philosophicus* (1921), 6.54
- Armaan Seth's own paper, on [PhilArchive](https://philarchive.org/rec/SETTOQ)

## License

The code is under the [MIT License](LICENSE). The music, pictures, models, sounds and fonts belong to the people above and keep their own licenses.
