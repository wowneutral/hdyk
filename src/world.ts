// A third canvas, for the one place that is neither the room nor the stars: Plato's cave. It has its own renderer and its
// own lens effects.

import * as THREE from "three";
import { BloomEffect, EdgeDetectionMode, EffectComposer, EffectPass, RenderPass, SMAAEffect, SMAAPreset, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
import { GradeEffect } from "./fx";
import { AirPass, ShutterPass } from "./air";
import { pace } from "./pace";
import { doze, handOver, small } from "./tidy";
import { buildCave, type Cave } from "./cave";

export type Place = { scene: THREE.Scene; camera: THREE.PerspectiveCamera; size(w: number, h: number, quality: number): void; update(dt: number, t: number): void; glow?(): number; /** its own air, and whether it wants a shutter */ air?: AirPass };

export function buildWorld(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false, depth: false });
  const DPR = Math.min(devicePixelRatio, 1.75); renderer.setPixelRatio(DPR);
  const empty = new THREE.Scene(), eye = new THREE.PerspectiveCamera(), composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  const pass = new RenderPass(empty, eye); composer.addPass(pass);
  const bloom = new BloomEffect({ luminanceThreshold: 0.8, luminanceSmoothing: 0.3, intensity: 0.85, mipmapBlur: true, radius: 0.74, resolutionScale: 0.5 });
  const vignette = new VignetteEffect({ offset: 0.32, darkness: 0.6 }), grade = new GradeEffect(new THREE.Vector3(-0.012, 0.0, 0.02), new THREE.Vector3(0.02, 0.008, -0.012), 1.14);
  // the cave has its own air; the pass that draws it sits here, empty, until there is one
  const shutter = new ShutterPass(eye); let air: AirPass | null = null; composer.addPass(shutter);
  composer.addPass(new EffectPass(eye, bloom)); composer.addPass(new EffectPass(eye, new ToneMappingEffect({ mode: ToneMappingMode.AGX }), grade, vignette));
  composer.addPass(new EffectPass(eye, new SMAAEffect({ preset: SMAAPreset.MEDIUM, edgeDetectionMode: EdgeDetectionMode.COLOR })));

  let cave: Promise<Cave> | null = null, here: Place | null = null;
  let quality = 1;
  /** Swap in the air and the shutter for the place on screen. */
  const breathe = (p: Place | null) => { if (air) { composer.removePass(air); air = null; } if (p?.air) { air = p.air; composer.addPass(air, 1); } shutter.cam = p?.camera ?? eye; };
  function resize() { if (!here) return; const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; renderer.setPixelRatio(here.glow ? DPR * quality : DPR); renderer.setSize(w, h, false); composer.setSize(w, h); here.size(w * DPR, h * DPR, quality); }
  const watch = new ResizeObserver(resize); watch.observe(canvas); doze(renderer, composer);

  // each place gets its own watch on the speed, because each is slow in its own way
  const watchSpeed = () => pace(DPR, (r) => { quality = r / DPR; resize(); }); let keep = watchSpeed();
  const timer = new THREE.Timer();
  const loop = (now: number) => {
    timer.update(now); const real = timer.getDelta(), dt = Math.min(real, 0.05); if (!here) return;
    keep.frame(real);
    here.update(dt, timer.getElapsed()); bloom.intensity = here.glow?.() ?? 0.85; if (air) air.t = timer.getElapsed(); if (here.air) shutter.look(real); else shutter.enabled = false; composer.render(dt);
  };
  return {
    renderer, bloom, vignette, grade, 
    cave: () => (cave ??= buildCave(renderer)),
    /** Put a place on screen (or nothing) and start or stop drawing. */
    show(p: Place | null) { if (p && p !== here) { quality = 1; keep = watchSpeed(); } here = p; if (p) { pass.mainScene = p.scene; pass.mainCamera = p.camera; breathe(p); resize(); renderer.setAnimationLoop(loop); } else { renderer.setAnimationLoop(null); doze(renderer, composer); } },
    /** The story has left the cave, and what it was made of has been thrown away. */
    forget() { this.show(null); cave = null; pass.mainScene = empty; pass.mainCamera = eye; breathe(null); },
    /** Neither place comes back after this: let go of the whole canvas. */
    free() { here = cave = null; renderer.setAnimationLoop(null); watch.disconnect(); composer.dispose(); renderer.dispose(); renderer.forceContextLoss(); },
    /** Draw one frame out of sight, so every shader is compiled before it is needed. */
    warm(p: Place) { if (small) handOver(p.scene); const was = here; here = p; pass.mainScene = p.scene; pass.mainCamera = p.camera; breathe(p); if (!was) p.size(64, 128, 1); p.update(0.016, 0); composer.render(0.016); here = was; if (was) { pass.mainScene = was.scene; pass.mainCamera = was.camera; } breathe(was); },
  };
}
