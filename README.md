# How do you know?

An interactive film about philosophical skepticism, made for the Hack Club Explorables Challenge.

You pick one thing you're sure of. The page keeps asking how you know it, until you run out of reasons. Then five famous thought experiments try to take it away: Plato's cave, Descartes's dream, Descartes's demon, Hume's sunrise, and the brain in a vat. At the end you see which answer to skepticism you gave, and where your own answers pull against each other.

It takes about fifteen minutes. Along the way you turn a shadow until it means something, walk out of a cave, run reality checks on a dream, let a demon change your arithmetic, wait through nearly two million mornings for one that doesn't come, send signals to a brain in a jar, raise your hands with G. E. Moore, and slide the stakes on DeRose's bank case.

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
- **The stars** are NASA's Deep Star Map 2020, a real map of the whole night sky. Your answers fly up into it and become a constellation (`src/space.ts`).
- **The cave** (`src/cave.ts`) was carved by code out of noise and lit once by ray tracing in Blender, with the light stored on every point of the rock. The thing that throws the shadows is one solid object with three outlines: it is what is left when you keep only the points that lie inside a bird, a tree and a person at once. The shadow is worked out live from where the fire is.
- **The study** (`src/room.ts`, `src/light.ts`, `src/outside.ts`) is a Dutch room of about 1641, when Descartes was living in the Netherlands. The panelling, floorboards, fireplace and leaded window are built point by point in code; the furniture is scanned, from Poly Haven. The map on the wall is a real world map printed in 1641. The rug is a real Star Ushak carpet, from the Met's own photograph. The light from the fire, the candles, the moon and the sky was ray traced separately and stored on 570,000 points, so each one can brighten, flicker or go out on its own. Moonlight through the leaded panes is worked out for every pixel. Both clocks show your real local time.
- **The fire** (`src/flame.ts`) is a fluid simulation: three sheets of gas rising off the logs, mixing with air, and burning where the mix is right. It was solved once, in Python, and filmed as a ten second loop. The blanket on the chair is a cloth simulation.
- **The Earth** (`src/earth.ts`) is NASA's Blue Marble and Black Marble, with an atmosphere that scatters light the way real air does. The clouds are thirteen real days in March 2022. When you hold the button, the days are added up like a long exposure photograph.
- **The lab** (`src/vat.ts`) is a laboratory of about 1960, lit the same way as the study: the lamp, the jar, the television and the cold light from the door are each stored on 330,000 points. The brain is not sculpted: it is the FreeSurfer `fsaverage` cortex, an average of MRI scans of real brains. Its blood vessels were grown along the folds by a shortest path search, and the light that sinks into it was ray traced. The television shows the study live, and the computer's tapes start and stop.
- **The hands** (`src/hands.ts`) are the open WebXR hand model with every finger joint free. The skin is gone: each hand is 60,000 points of light that stream in from the sky and settle where the skin would be.
- **Effects** (`src/fx.ts`): a split screen for the dream test, a dream filter, an ink drawing pass, burn-away edges on the furniture, 170,000 points that collapse into one light, and a scan and tear for the vat.
- **Music** is by the composer Scott Buckley, fifteen pieces cut to fit. The long shots run on the music's own clock, so the cuts land on the beat (`src/audio.ts`).
- **Speed** (`src/pace.ts`): the page times its own frames. On a slower computer it draws fewer pixels until it runs smoothly, and gives them back if that made no difference.
- **Motion** is GSAP. Everything respects `prefers-reduced-motion`.

No AI generated images, music or sound are used. Most of the code was written with an AI assistant.

## Credits

**Music:** Scott Buckley (www.scottbuckley.com.au), released under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): Titan, Adrift Among Infinite Stars, Shadows and Dust, Passage of Time, Midvinter, Reverie, Monomyth: The Encounter, Time and Space, Aurora, Hymn to the Dawn, Race the Sun, Uprising, Decoherence, Stars in Her Skies, Last and First Light. Cut to length, joined and re-encoded for this page.

**The sun:** Courtesy of NASA/SDO and the AIA, EVE, and HMI science teams, by way of [Helioviewer.org](https://helioviewer.org).

**The Earth:** NASA Blue Marble and Black Marble; clouds from the VIIRS instrument on Suomi NPP, by way of [NASA Worldview](https://worldview.earthdata.nasa.gov). **The moon:** [NASA CGI Moon Kit](https://svs.gsfc.nasa.gov/4720), from Lunar Reconnaissance Orbiter photographs.

**The sky:** [Deep Star Maps 2020](https://svs.gsfc.nasa.gov/4851), NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia DR2: ESA/Gaia/DPAC. **The galaxy:** [Artist's impression of the Milky Way](https://www.eso.org/public/images/eso1339g/), NASA/JPL-Caltech/ESO/R. Hurt, CC BY 4.0, resized and layered.

**The map:** Henricus Hondius, [Nova totius terrarum orbis geographica ac hydrographica tabula](https://www.loc.gov/item/2017585792/), Amsterdam, 1641. Library of Congress, Geography and Map Division. Public domain.

**The rug:** ["Star Ushak" carpet](https://www.metmuseum.org/art/collection/search/445364), 16th to 17th century. The Metropolitan Museum of Art, open access (CC0). Straightened from the museum's photograph.

**Models, textures and HDRIs**, all CC0, from [Poly Haven](https://polyhaven.com): ArmChair_01, ClassicNightstand_01, GothicCabinet_01, Rockingchair_01, side_table_01, book_encyclopedia_set_01, marble_bust_01, brass_candleholders, brass_goblets, wooden_candlestick, food_apple_01, fancy_picture_frame_02, ornate_mirror_01, antique_ceramic_vase_01, vintage_grandfather_clock_01, vintage_pocket_watch, vintage_oil_lamp, round_spectacles, potted_plant_01, wicker_basket_01, Television_01, metal_office_desk, metal_stool_01, metal_tool_chest, metal_trash_can, worn_metal_rack, desk_lamp_arm_01, hanging_industrial_lamp, industrial_wall_lamp, vintage_microscope, vintage_spacecraft_instrument, power_box_01, utility_box_02, wall_clock, clipboard; textures wood_table_worn, fine_grained_wood, rough_wood, white_plaster_02, marble_01, castle_brick_02_red, pine_bark, velour_velvet, poly_wool_herringbone, rock_face_03, rock_wall_03, concrete_floor_worn_001; HDRIs table_mountain_1, kloofendal_48d_partly_cloudy_puresky, kloofendal_overcast_puresky.

**The brain:** the `fsaverage6` cortical surface from FreeSurfer (Laboratory for Computational Neuroimaging, Martinos Center, Massachusetts General Hospital), fetched with nilearn and used under the FreeSurfer Software License.

**The hands:** the generic hand models from the WebXR Input Profiles project (`@webxr-input-profiles/assets`, MIT).

**Sounds:** fire, campfire, cave, clock, wind and water recordings by Joseph Sardin, [BigSoundBank](https://bigsoundbank.com) (CC0). Orchestra hits from [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios (CC0). Harp from [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments) by Nicholaus P. Brosowsky (CC BY 3.0). Pages, cloth, doors and machines by Kenney (www.kenney.nl, CC0). Rain: "Rain against the window", Wikimedia Commons, public domain. All trimmed and re-encoded.

**Fonts:** Tilt Warp, Atkinson Hyperlegible and IM Fell English (all SIL Open Font License), via Fontsource.

**Libraries:** three.js (MIT), postprocessing (Zlib), troika-three-text (MIT), GSAP (Standard License), Vite (MIT).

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
