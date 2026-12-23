// Post-processing: the camera "lens" for every chapter. Each effect has one amount uniform the story tweens,
// and its pass switches itself off when the amount is zero, so you only pay for what's on screen.

import * as THREE from "three";
import {
  BloomEffect, Effect, EffectAttribute, EffectComposer, EffectPass, SMAAEffect, SMAAPreset, EdgeDetectionMode,
  Pass, ToneMappingEffect, ToneMappingMode, VignetteEffect, DepthOfFieldEffect,
} from "postprocessing";
import { AirPass, ShutterPass } from "./air";

const HASH = /* glsl */ `
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h12(i), h12(i + vec2(1, 0)), f.x), mix(h12(i + vec2(0, 1)), h12(i + vec2(1, 1)), f.x), f.y); }
float fbm2(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;

/**
 * The dream. The picture flows along a domain-warped noise field (like heat haze, not a sine wobble),
 * the lens breathes, colours split at the edges, bright things bloom into a halation glow,
 * the grade goes pastel with an oil-film shimmer at the rim, and two light leaks drift across.
 */
class DreamEffect extends Effect {
  constructor() {
    super("DreamEffect", /* glsl */ `
      uniform float uAmount;
      ${HASH}
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        if (uAmount <= 0.0) { outputColor = inputColor; return; }
        float t = time * 0.12;
        vec2 q = vec2(fbm2(uv * 2.0 + t), fbm2(uv * 2.0 + vec2(5.2, 1.3) - t));
        vec2 w = vec2(fbm2(uv * 2.4 + 3.0 * q + vec2(1.7, 9.2) + t * 0.6), fbm2(uv * 2.4 + 3.0 * q + vec2(8.3, 2.8) - t * 0.5));
        vec2 c = uv - 0.5; float r = length(c);
        vec2 p = uv + (w - 0.5) * 0.03 * uAmount + c * sin(time * 0.55) * 0.012 * uAmount;
        vec2 ca = c * r * 0.035 * uAmount;
        vec3 col = vec3(texture2D(inputBuffer, p + ca).r, texture2D(inputBuffer, p).g, texture2D(inputBuffer, p - ca).b);
        vec3 glow = vec3(0.0);
        for (int i = 0; i < 12; i++) {
          float a = 6.2831853 * float(i) / 12.0 + time * 0.05;
          vec2 o = vec2(cos(a), sin(a)) * (0.01 + 0.008 * mod(float(i), 3.0)) * uAmount;
          glow += texture2D(inputBuffer, p + o).rgb;
        }
        glow /= 12.0;
        col = mix(col, max(col, glow), 0.55) + glow * vec3(1.0, 0.72, 0.88) * 0.28 * uAmount;
        float l = dot(col, vec3(0.299, 0.587, 0.114));
        vec3 pastel = mix(vec3(l), col, 0.78) * vec3(1.05, 0.97, 1.12) + vec3(0.03, 0.02, 0.05);
        vec3 irid = 0.5 + 0.5 * cos(6.2831853 * (r * 1.6 + time * 0.05 + vec3(0.0, 0.33, 0.67)));
        pastel += irid * smoothstep(0.32, 0.78, r) * 0.09;
        float leak = smoothstep(0.75, 0.0, distance(uv, vec2(0.15 + 0.12 * sin(time * 0.21), 0.82))) * 0.28
                   + smoothstep(0.6, 0.0, distance(uv, vec2(0.88, 0.18 + 0.12 * cos(time * 0.17)))) * 0.2;
        pastel += vec3(1.0, 0.58, 0.42) * leak;
        outputColor = vec4(mix(inputColor.rgb, pastel, uAmount), inputColor.a);
      }`, { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map([["uAmount", new THREE.Uniform(0)]]) });
  }
}

/**
 * The film stock. A gentle S-curve, shadows pushed a little towards teal and highlights towards amber, blacks
 * lifted a touch the way a print never reaches true black, and fine grain that sits in the mid tones.
 */
export class GradeEffect extends Effect {
  constructor(shadow = new THREE.Vector3(-0.012, 0.004, 0.022), high = new THREE.Vector3(0.03, 0.01, -0.025), sat = 1) {
    super("GradeEffect", /* glsl */ `
      uniform float uAmount, uSat; uniform vec3 uShadow, uHigh;
      ${HASH}
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        // work in a perceptual space (roughly gamma 2), where a curve and a tint behave the way the eye expects
        vec3 v = sqrt(clamp(inputColor.rgb, 0.0, 1.0));
        float l = dot(v, vec3(0.2126, 0.7152, 0.0722));
        v = mix(v, v * v * (3.0 - 2.0 * v), 0.22 * uAmount);
        v *= 1.0 + (uShadow * (1.0 - smoothstep(0.05, 0.5, l)) + uHigh * smoothstep(0.45, 1.0, l)) * 2.0 * uAmount;
        v = mix(vec3(0.022, 0.02, 0.024) * uAmount, vec3(1.0), v);
        float g = h12(uv * resolution + fract(time * 7.13) * 431.7) - 0.5;
        v += g * 0.035 * (0.3 + l * (1.0 - l) * 2.4) * uAmount;
        vec3 c = max(v, 0.0); c *= c; c = max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, uSat), 0.0);
        outputColor = vec4(c, inputColor.a);
      }`, { uniforms: new Map<string, THREE.Uniform>([["uAmount", new THREE.Uniform(1)], ["uShadow", new THREE.Uniform(shadow)], ["uHigh", new THREE.Uniform(high)], ["uSat", new THREE.Uniform(sat)]]) });
  }
}

/** Colours and shapes doubted: only an ink drawing of the room is left, and its lines boil. */
class InkEffect extends Effect {
  constructor() {
    super("InkEffect", /* glsl */ `
      uniform float uAmount;
      float lum(vec2 p) { vec3 c = texture2D(inputBuffer, p).rgb; float l = dot(c, vec3(0.299, 0.587, 0.114)); return l / (1.0 + l); }
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        if (uAmount <= 0.0) { outputColor = inputColor; return; }
        float frame = floor(time * 8.0);
        vec2 j = (vec2(hash(uv * 91.0 + frame), hash(uv * 37.0 - frame)) - 0.5) * texelSize * 1.2;
        vec2 o = texelSize * 1.6;
        float tl = lum(uv + j + vec2(-o.x, o.y)), t = lum(uv + j + vec2(0.0, o.y)), tr = lum(uv + j + o);
        float l = lum(uv + j - vec2(o.x, 0.0)), r = lum(uv + j + vec2(o.x, 0.0));
        float bl = lum(uv + j - o), b = lum(uv + j - vec2(0.0, o.y)), br = lum(uv + j + vec2(o.x, -o.y));
        float gx = -tl - 2.0 * l - bl + tr + 2.0 * r + br;
        float gy = -tl - 2.0 * t - tr + bl + 2.0 * b + br;
        float edge = smoothstep(0.035, 0.16, length(vec2(gx, gy)));
        float grain = hash(floor(uv / texelSize / 2.0) + frame * 0.01) * 0.012;
        vec3 paper = vec3(0.03, 0.026, 0.022) + grain;
        outputColor = vec4(mix(inputColor.rgb, paper + vec3(0.9, 0.84, 0.74) * edge, uAmount), inputColor.a);
      }`, { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map([["uAmount", new THREE.Uniform(0)]]) });
  }
}

/**
 * The simulation showing its seams. A curved CRT glass, an aperture grille and scanlines,
 * colour channels that slip apart, lines that jitter, and on a burst, blocks of the picture
 * that tear sideways. `uGlitch` is a short burst on top of the steady `uAmount`.
 */
class VatEffect extends Effect {
  constructor() {
    super("VatEffect", /* glsl */ `
      uniform float uAmount, uGlitch, uScan;
      ${HASH}
      vec2 barrel(vec2 uv, float k) { vec2 c = uv - 0.5; return 0.5 + c * (1.0 + k * dot(c, c)); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        float A = max(uAmount, uGlitch);
        if (A <= 0.0 && uScan <= 0.0) { outputColor = inputColor; return; }
        vec2 p = barrel(uv, 0.16 * uAmount);
        float bt = floor(time * 14.0);
        // thin horizontal slices tear sideways, like a bad video signal (not big blocks)
        vec2 blk = floor(p * vec2(3.0, 48.0));
        float g = step(1.0 - 0.12 * uGlitch - 0.004 * uAmount, h12(blk + bt));
        p.x += (h12(vec2(blk.y, bt)) - 0.5) * 0.06 * g;
        p.x += (h12(vec2(floor(p.y * 320.0), bt)) - 0.5) * 0.0025 * (uAmount + uGlitch * 5.0);
        p.y += uGlitch * 0.02 * sin(time * 40.0) * step(0.8, h12(vec2(bt, 3.0)));
        vec2 off = vec2(0.0018 + 0.012 * uGlitch, 0.0) * (0.4 + A);
        vec3 col = vec3(texture2D(inputBuffer, p + off).r, texture2D(inputBuffer, p).g, texture2D(inputBuffer, p - off).b);
        float scan = 0.8 + 0.2 * sin(p.y * resolution.y * 3.14159);
        float grille = 0.92 + 0.08 * sin(p.x * resolution.x * 2.094);
        vec3 crt = col * scan * grille;
        float l = dot(crt, vec3(0.3, 0.59, 0.11));
        crt = mix(crt, vec3(l) * vec3(0.55, 1.0, 1.06) + crt * 0.35, 0.5);
        crt += (h12(p * resolution + time * 60.0) - 0.5) * 0.07 * A;
        crt += vec3(0.0, 0.9, 1.0) * g * 0.08;
        // the scan: a bright line sweeps down the screen and everything above it turns to simulation
        float sy = 1.0 - uScan;
        float above = step(sy, uv.y);
        float line = exp(-abs(uv.y - sy) * 220.0) * step(0.0001, uScan) * step(uScan, 0.999);
        vec2 e = uv - 0.5; float inside = step(abs(barrel(uv, 0.16 * uAmount).x - 0.5), 0.5) * step(abs(barrel(uv, 0.16 * uAmount).y - 0.5), 0.5);
        float edge = smoothstep(0.5, 0.42, max(abs(e.x), abs(e.y)) * (1.0 + 0.16 * uAmount));
        vec3 sim = mix(inputColor.rgb, crt * mix(1.0, edge, uAmount) * inside, max(uAmount, uGlitch));
        sim = mix(sim, crt, above * (1.0 - uAmount) * step(0.0001, uScan));
        sim += vec3(0.5, 1.0, 1.0) * line * 1.5;
        outputColor = vec4(sim, inputColor.a);
      }`, {
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map([["uAmount", new THREE.Uniform(0)], ["uGlitch", new THREE.Uniform(0)], ["uScan", new THREE.Uniform(0)]]),
    });
  }
}

/**
 * Renders the scene, and in the dream chapter renders it a second time in the dream state
 * into one side of the frame, so two versions of the same live room sit side by side.
 */
export class SplitRenderPass extends Pass {
  split = -1;              // 0..1 screen x of the divider; -1 = no split
  dreamLeft = false;
  setState: (dream: boolean) => void = () => {};
  dreamFull = false;       // render the whole frame in the dream state
  private sc: THREE.Scene;
  private cam: THREE.Camera;
  constructor(scene: THREE.Scene, camera: THREE.Camera) {
    super("SplitRenderPass");
    this.sc = scene; this.cam = camera;
    this.needsSwap = false; this.needsDepthBlit = true;               // the air, the shutter and the lens all need to know how far away things are
  }
  /** Film somewhere else (the lab is a place of its own). */
  look(scene: THREE.Scene) { this.sc = scene; }
  render(renderer: THREE.WebGLRenderer, inputBuffer: THREE.WebGLRenderTarget) {
    const target = this.renderToScreen ? null : inputBuffer;
    const auto = renderer.autoClear;
    if (this.split < 0) {
      this.setState(this.dreamFull);
      renderer.setRenderTarget(target); renderer.render(this.sc, this.cam);
      return;
    }
    const w = inputBuffer.width, h = inputBuffer.height, x = Math.round(this.split * w);
    this.setState(this.dreamLeft);
    inputBuffer.scissor.set(0, 0, x, h); inputBuffer.scissorTest = true;
    renderer.setRenderTarget(target); renderer.render(this.sc, this.cam);
    this.setState(!this.dreamLeft);
    inputBuffer.scissor.set(x, 0, w - x, h);
    renderer.setRenderTarget(target); renderer.autoClear = true; renderer.render(this.sc, this.cam);
    inputBuffer.scissorTest = false;
    renderer.autoClear = auto;
  }
}

export function buildFx(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  const split = new SplitRenderPass(scene, camera);
  composer.addPass(split);
  // the air in the room, then the shutter, then the lens, in the order light meets them
  const air = new AirPass(camera, { lights: 6, scale: 0.4 }), shutter = new ShutterPass(camera), dof = new DepthOfFieldEffect(camera, { worldFocusDistance: 3, worldFocusRange: 1.5, bokehScale: 3, resolutionScale: 0.5 }), dofPass = new EffectPass(camera, dof);
  composer.addPass(air); composer.addPass(shutter); composer.addPass(dofPass); dofPass.enabled = false;
  /** Focus on something so many metres away. `blur` is how open the lens is; at zero everything is sharp, and it costs nothing. */
  const focus = (dist: number, blur: number) => { dofPass.enabled = blur > 0.08; if (!dofPass.enabled) return; dof.cocMaterial.worldFocusDistance = dist; dof.cocMaterial.worldFocusRange = Math.max(0.12, dist * 0.62); dof.bokehScale = blur; };
  const bloom = new BloomEffect({ luminanceThreshold: 0.85, luminanceSmoothing: 0.35, intensity: 0.95, mipmapBlur: true, radius: 0.72, resolutionScale: 0.5 });
  composer.addPass(new EffectPass(camera, bloom));
  const dream = new DreamEffect(); const dreamPass = new EffectPass(camera, dream); composer.addPass(dreamPass);
  const ink = new InkEffect(); const inkPass = new EffectPass(camera, ink); composer.addPass(inkPass);
  const vat = new VatEffect(); const vatPass = new EffectPass(camera, vat); composer.addPass(vatPass);
  const vignette = new VignetteEffect({ offset: 0.28, darkness: 0.72 });
  const grade = new GradeEffect(undefined, undefined, 1.13);
  composer.addPass(new EffectPass(camera, new ToneMappingEffect({ mode: ToneMappingMode.AGX }), grade, vignette));
  // smoothing jagged edges has to come last, in a pass of its own: it reads the finished picture. Sharing a pass
  // made it read the raw one, and paint unlit pixels back in around everything bright.
  composer.addPass(new EffectPass(camera, new SMAAEffect({ preset: SMAAPreset.MEDIUM, edgeDetectionMode: EdgeDetectionMode.COLOR })));

  const u = (e: Effect, n = "uAmount") => e.uniforms.get(n)!;
  const amounts = { dream: u(dream), ink: u(ink), vat: u(vat), glitch: u(vat, "uGlitch"), scan: u(vat, "uScan") };
  return {
    composer, split, air, shutter, focus, bloom, vignette, grade, amounts,
    setSize(w: number, h: number) { composer.setSize(w, h); },
    /** Run every lens effect once, so their shaders are compiled now instead of stalling a frame later. */
    warm() { dofPass.enabled = shutter.enabled = dreamPass.enabled = inkPass.enabled = vatPass.enabled = true; composer.render(0.016); dofPass.enabled = shutter.enabled = dreamPass.enabled = inkPass.enabled = vatPass.enabled = false; },
    /** Turn off passes whose effect is at zero. */
    update() {
      dreamPass.enabled = amounts.dream.value > 0.001;
      inkPass.enabled = amounts.ink.value > 0.001;
      vatPass.enabled = amounts.vat.value > 0.001 || amounts.glitch.value > 0.001 || amounts.scan.value > 0.001;
    },
  };
}
