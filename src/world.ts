// A third canvas, shared by the two places that are neither the room nor the stars: Plato's cave and the Earth from
// orbit. One renderer and one set of lens effects serve both; only one of them is ever running.

import * as THREE from "three";
import { BloomEffect, EdgeDetectionMode, EffectComposer, EffectPass, RenderPass, SMAAEffect, SMAAPreset, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
import { GradeEffect } from "./fx";
import { pace } from "./pace";
import { buildEarth, type Earth } from "./earth";
import { buildCave, type Cave } from "./cave";

export type Place = { scene: THREE.Scene; camera: THREE.PerspectiveCamera; size(w: number, h: number, quality: number): void; update(dt: number, t: number): void; glow?(): number };

export function buildWorld(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false, depth: false });
  const DPR = Math.min(devicePixelRatio, 1.75); renderer.setPixelRatio(DPR);
  const empty = new THREE.Scene(), eye = new THREE.PerspectiveCamera(), composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  const pass = new RenderPass(empty, eye); composer.addPass(pass);
  const bloom = new BloomEffect({ luminanceThreshold: 0.8, luminanceSmoothing: 0.3, intensity: 0.85, mipmapBlur: true, radius: 0.74, resolutionScale: 0.5 });
  const vignette = new VignetteEffect({ offset: 0.32, darkness: 0.6 }), grade = new GradeEffect(new THREE.Vector3(-0.012, 0.0, 0.02), new THREE.Vector3(0.02, 0.008, -0.012));
  composer.addPass(new EffectPass(eye, bloom)); composer.addPass(new EffectPass(eye, new ToneMappingEffect({ mode: ToneMappingMode.AGX }), grade, vignette));
  composer.addPass(new EffectPass(eye, new SMAAEffect({ preset: SMAAPreset.MEDIUM, edgeDetectionMode: EdgeDetectionMode.COLOR })));

  let earth: Promise<Earth> | null = null, cave: Promise<Cave> | null = null, here: Place | null = null;
  let w = 1, h = 1, quality = 1;
  function resize() { w = canvas.clientWidth || innerWidth; h = canvas.clientHeight || innerHeight; renderer.setPixelRatio(here?.glow ? DPR * quality : DPR); renderer.setSize(w, h, false); composer.setSize(w, h); here?.size(w * DPR, h * DPR, quality); }
  const watch = new ResizeObserver(resize); watch.observe(canvas); resize();

  // each place gets its own watch on the speed, because the cave and the Earth are slow in different ways
  const watchSpeed = () => pace(DPR, (r) => { quality = r / DPR; resize(); }); let keep = watchSpeed();
  const timer = new THREE.Timer();
  const loop = (now: number) => {
    timer.update(now); const real = timer.getDelta(), dt = Math.min(real, 0.05); if (!here) return;
    keep.frame(real);
    here.update(dt, timer.getElapsed()); bloom.intensity = here.glow?.() ?? 0.85; composer.render(dt);
  };
  return {
    renderer, bloom, vignette, grade,
    earth: () => (earth ??= buildEarth(renderer)), cave: () => (cave ??= buildCave(renderer)),
    /** Put a place on screen (or nothing) and start or stop drawing. */
    show(p: Place | null) { if (p && p !== here) { quality = 1; keep = watchSpeed(); } here = p; if (p) { pass.mainScene = p.scene; pass.mainCamera = p.camera; resize(); renderer.setAnimationLoop(loop); } else renderer.setAnimationLoop(null); },
    /** Neither place comes back after this: let go of the whole canvas. */
    free() { here = null; renderer.setAnimationLoop(null); watch.disconnect(); composer.dispose(); renderer.dispose(); renderer.forceContextLoss(); },
    /** Draw one frame out of sight, so every shader is compiled before it is needed. */
    warm(p: Place) { const was = here; here = p; pass.mainScene = p.scene; pass.mainCamera = p.camera; p.size(w * DPR, h * DPR, quality); p.update(0.016, 0); composer.render(0.016); here = was; if (was) { pass.mainScene = was.scene; pass.mainCamera = was.camera; } },
  };
}
