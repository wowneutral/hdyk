# How do you know?

An interactive film about philosophical skepticism, made for the Hack Club Explorables Challenge.

**[Play it here: hdyk.pages.dev](https://hdyk.pages.dev)**

![A sunrise over the sea, drawn by the page](docs/sunrise.jpg)

| | |
|---|---|
| ![A town at night by the sea](docs/night.jpg) | ![Two hands held up to the light](docs/hands.jpg) |

![The ladder, against the stars](docs/ladder.jpg)

You pick one thing you're sure of. The page keeps asking how you know it, until you run out of reasons. Then five famous thought experiments try to take it away: Plato's cave, Descartes's dream, Descartes's demon, Hume's sunrise, and the brain in a vat. At the end you see which answer to skepticism you gave, and where your own answers pull against each other.

It takes about fifteen minutes. Along the way you turn a shadow until it means something, walk out of a cave, run reality checks on a dream, let a demon change your arithmetic, wait through nearly two million mornings for one that doesn't come, send signals to a brain in a jar, raise your hands with G. E. Moore, and slide the stakes on DeRose's bank case.

## Built with

- [TypeScript](https://www.typescriptlang.org) and [Vite](https://vite.dev)
- [three.js](https://threejs.org) and WebGL 2, with shaders for the sky, the sea, the fire, the black hole and more
- [GSAP](https://gsap.com) for motion, and the Web Audio API for sound
- [Blender](https://www.blender.org) and Python for the light in the rooms and the cave

It runs in any modern browser. Nothing to install, download or log in to.

## Run it

You need Node 20 or newer.

```
npm install
npm run dev -- --open
```

On a Mac you can also double click `Run How Do You Know.command`.

`npm run build` writes a static site to `dist/` that works from any folder or static host.

## How it's made

- **The sun** in the opening and in "I think" is not drawn. It is real footage from NASA's Solar Dynamics Observatory: 1,150 photographs from 19 July 2012 and 364 from 31 August 2012, in two colours of ultraviolet light, stacked, tinted and timed to the music (`src/sunfilm.ts`).
- **The first screen** (`src/eclipse.ts`) is a total eclipse. The ring draws itself as things load, and the dark disc is the button. In the opening titles, burning gas with real depth hangs round the loops on the sun, lit from inside by them (`src/heat.ts`).
- **The stars** are NASA's Deep Star Map 2020, a real map of the whole night sky. Your answers fly up into it and become a constellation (`src/space.ts`).
- **"I think"** (`src/think.ts`, `src/deep.ts`) is one long shot cut to the drums. The nebulas and the galaxy are telescope photographs that were taken apart and given depth, so the camera can really go between the pillars and over the disc; around them are gas, dust and 150,000 stars drawn live. The black hole (`src/hole.ts`) follows every ray of light through curved space, 230 steps at a time, which is why you can see the far side of the disc over the top. The words at the end are embers (`src/words.ts`).
- **The air** (`src/air.ts`) in the study, the lab and the cave is worked out for every pixel: smoke lit by the fire, beams from the way out, dust in focus and out of it, and a shutter that smears what moves.
- **The cave** (`src/cave.ts`) was carved by code out of noise and lit once by ray tracing in Blender, with the light stored on every point of the rock. The thing that throws the shadows is one solid object with three outlines: it is what is left when you keep only the points that lie inside a bird, a tree and a person at once. The shadow is worked out live from where the fire is.
- **The study** (`src/room.ts`, `src/light.ts`, `src/outside.ts`) is a Dutch room of about 1641, when Descartes was living in the Netherlands. The panelling, floorboards, fireplace and leaded window are built point by point in code; the furniture is scanned, from Poly Haven. The map on the wall is a real world map printed in 1641. The rug is a real Star Ushak carpet, from the Met's own photograph. The light from the fire, the candles, the moon and the sky was ray traced separately and stored on 570,000 points, so each one can brighten, flicker or go out on its own. Moonlight through the leaded panes is worked out for every pixel. Both clocks show your real local time.
- **The fire** (`src/flame.ts`) is a fluid simulation: three sheets of gas rising off the logs, mixing with air, and burning where the mix is right. It was solved once, in Python, and filmed as a ten second loop. The blanket on the chair is a cloth simulation.
- **The mornings** (`src/dawn.ts`, `src/reel.ts`) are drawn from scratch, with no footage. For every pixel a shader works out the colour of the air, two sheets of cloud lit by whatever sunlight gets that far, and the sea, where each bit of water is a small mirror. The colour of the sky at every height of the sun is worked out beforehand by `tools/sky.py`. When you hold the screen the days go by in time with the music. Then the camera backs away until all 1,826,213 of them are on the screen. That wall is not stored anywhere: the shader works out which morning each pixel is looking at, picks one of eight for it, and reads it from one small picture.
- **The lab** (`src/vat.ts`) is a laboratory of about 1960, lit the same way as the study: the lamp, the jar, the television and the cold light from the door are each stored on 330,000 points. The brain is not sculpted: its shape comes from a 7 Tesla MRI scan of one real brain. Its colour is painted on, its blood vessels were grown along the folds by a shortest path search, and the light that sinks into it was ray traced. The television shows the study live, and the computer's tapes start and stop.
- **The hands** (`src/reel.ts`) are a 3D model (a sculpt by the Blender Studio, CC0) lit from behind, saved as sixteen pictures that each turn a little further than the last. The page fades between them, so the hands turn and sway as you raise them and there is no video to load. The second one is the same hand, flipped.
- **The ladder** (`src/ladder.ts`) at the end is built in code out of a scan of old weathered wood. Every rung that breaks is made in four pieces whose splintered ends fit into each other, so nobody can see that it is already broken until it goes.
- **Effects** (`src/fx.ts`): a split screen for the dream test, a dream filter, an ink drawing pass, burn-away edges on the furniture, 170,000 points that collapse into one light, and a scan and tear for the vat.
- **Music** is by the composer Scott Buckley, fifteen pieces cut to fit. The long shots run on the music's own clock, so the cuts land on the beat (`src/audio.ts`).
- **Speed** (`src/pace.ts`): the page times its own frames. On a slower computer it draws fewer pixels until it runs smoothly, and gives them back if that made no difference.
- **Memory** (`src/pictures.ts`, `src/tidy.ts`): a phone closes a web page that takes too much memory, so each place is given back as soon as the story leaves it. Phones also get their own set of pictures in ASTC, the packed format their graphics chips read directly, which takes a sixth of the room or less. `tools/phone_pictures.py` makes them.
- **Your place** is kept in the browser. If the page closes, it offers to carry on from the part you had got to, and "Parts" goes to any of them. A link can ask for one too, like `#vat`.
- **Motion** is GSAP. Everything respects `prefers-reduced-motion`.

No AI generated images, music or sound are used. Most of the code was written with an AI assistant.

## Credits

**Music:** Scott Buckley (www.scottbuckley.com.au), released under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): Titan, Adrift Among Infinite Stars, Shadows and Dust, Passage of Time, Midvinter, Reverie, Monomyth: The Encounter, Time and Space, Aurora, Hymn to the Dawn, Race the Sun, Uprising, Decoherence, Stars in Her Skies, Last and First Light. Cut to length, joined and re-encoded for this page.

**The sun:** Courtesy of NASA/SDO and the AIA, EVE, and HMI science teams, by way of [Helioviewer.org](https://helioviewer.org).

**The sunrises:** drawn by the page. The method for the sky follows Sébastien Hillaire, "A Scalable and Production Ready Sky and Atmosphere Rendering Technique" (2020).

**The sky:** [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851), NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia DR2: ESA/Gaia/DPAC.

**The galaxy:** [Messier 83](https://www.eso.org/public/images/eso0825a/), ESO, CC BY 4.0. **The pillars:** [the Pillars of Creation](https://esahubble.org/images/heic1501a/), NASA, ESA/Hubble and the Hubble Heritage Team, CC BY 4.0. **The ridge:** [the Cosmic Cliffs](https://esawebb.org/images/weic2205a/), NASA, ESA, CSA, and STScI, CC BY 4.0. All three were cut out, their stars were removed, and they were given depth.

**The map:** Henricus Hondius, [Nova totius terrarum orbis geographica ac hydrographica tabula](https://www.loc.gov/item/2017585792/), Amsterdam, 1641. Library of Congress, Geography and Map Division. Public domain.

**The rug:** ["Star Ushak" carpet](https://www.metmuseum.org/art/collection/search/445364), 16th to 17th century. The Metropolitan Museum of Art, open access (CC0). Straightened from the museum's photograph.

**Models, textures and HDRIs**, all CC0, from [Poly Haven](https://polyhaven.com): ArmChair_01, ClassicNightstand_01, GothicCabinet_01, Rockingchair_01, side_table_01, book_encyclopedia_set_01, marble_bust_01, brass_candleholders, brass_goblets, wooden_candlestick, food_apple_01, fancy_picture_frame_02, ornate_mirror_01, antique_ceramic_vase_01, vintage_grandfather_clock_01, vintage_pocket_watch, vintage_oil_lamp, round_spectacles, potted_plant_01, wicker_basket_01, Television_01, metal_office_desk, metal_stool_01, metal_tool_chest, metal_trash_can, worn_metal_rack, desk_lamp_arm_01, hanging_industrial_lamp, industrial_wall_lamp, vintage_microscope, vintage_spacecraft_instrument, power_box_01, utility_box_02, wall_clock, clipboard; textures wood_table_worn, fine_grained_wood, rough_wood, white_plaster_02, marble_01, castle_brick_02_red, pine_bark, velour_velvet, poly_wool_herringbone, rock_face_03, rock_wall_03, concrete_floor_worn_001; HDRIs table_mountain_1, kloofendal_48d_partly_cloudy_puresky, kloofendal_overcast_puresky.

**The brain:** "7 Tesla MRI of the ex vivo human brain at 100 micron resolution", Edlow and others, 2019. [OpenNeuro ds002179](https://openneuro.org/datasets/ds002179), CC0.

**The sky behind the hands:** ["Close Up Shot of a Human's Hand"](https://www.pexels.com/video/close-up-shot-of-a-human-s-hand-8928261/) by SHVETS production, under the [Pexels licence](https://www.pexels.com/license/).

**Sounds:** fire, campfire, cave, clock, wind and water recordings by Joseph Sardin, [BigSoundBank](https://bigsoundbank.com) (CC0). Orchestra hits from [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios (CC0). Harp from [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments) by Nicholaus P. Brosowsky (CC BY 3.0). Pages, cloth, doors, machines and breaking wood by Kenney (www.kenney.nl, CC0). Rain: "Rain against the window", Wikimedia Commons, public domain. All trimmed and re-encoded.

**Fonts:** Jost, and IM Fell English for the page on Descartes's desk (all SIL Open Font License), via Fontsource.

**Libraries:** three.js (MIT), postprocessing (Zlib), troika-three-text (MIT), GSAP (Standard License), Vite (MIT). The pictures for phones were packed with Arm's [astcenc](https://github.com/ARM-software/astc-encoder) (Apache 2.0).

**Quotations:** Descartes from John Veitch's translation of the Meditations (1901), Plato from Benjamin Jowett's Republic, Hume from the Enquiry itself, all in the public domain.

## Sources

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

The code is under the [MIT License](LICENSE). The music, pictures, models, sounds and fonts belong to the people in the credits and keep their own licenses.
