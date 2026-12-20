# How do you know?

An interactive walk through philosophical skepticism, made for the Hack Club Explorables Challenge.

You pick one thing you're sure of. The page keeps asking how you know it until you hit Agrippa's trilemma. Then three thought experiments try to take it away: Descartes's dream, Descartes's demon, and the brain in a vat. At the end you see which answer to skepticism you gave, and where your own answers pull against each other.

It takes about ten minutes.

## Run it

You need Node 20 or newer.

```
npm install
npm run dev
```

On a Mac you can also double click `Run How Do You Know.command`.

`npm run build` writes a static site to `dist/` that works from any folder or GitHub Pages.

## How it's made

- **The room** is Descartes's study from Meditation I, built in Blender 4.2 from a Python script (`blender/study.py`) and rendered with Cycles. The same scene is rendered four times: the real room, a dream version with three impossible details, the room with the fire out, and the empty room. A depth pass is saved alongside.
- **The picture** in the browser is one three.js full screen quad with a fragment shader (`src/scene.ts`). It mixes the four renders and the depth map to do the parallax, the firelight flicker, the dream warp, the burn between rooms as you doubt them, the line drawing, the single light of the cogito, and the vat.
- **The story** is plain TypeScript (`src/main.ts`). All text lives in `src/copy.ts`.
- **Motion** is GSAP. Everything respects `prefers-reduced-motion`.

No AI generated images or audio are used anywhere. Code was written with AI assistance.

## Credits

3D models and textures, all CC0, from [Poly Haven](https://polyhaven.com):
ArmChair_01, ClassicNightstand_01, GothicCabinet_01, book_encyclopedia_set_01, mantel_clock_01, marble_bust_01, brass_candleholders, brass_goblets, food_apple_01, fancy_picture_frame_01 (with its scanned landscape painting), antique_ceramic_vase_01, plastered_wall_04, old_wood_floor, large_sandstone_blocks_01, dark_wooden_planks, quatrefoil_jacquard_fabric.

Fonts: IBM Plex Sans (SIL Open Font License) and EB Garamond (SIL Open Font License), via Fontsource.

Libraries: three.js (MIT), GSAP (Standard License), Vite (MIT).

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
