// Post-processing: the camera "lens" for every chapter. Each effect has one amount uniform the story tweens.

import * as THREE from "three";
import {
  BlendFunction, BloomEffect, Effect, EffectAttribute, EffectComposer, EffectPass, GodRaysEffect,
  NoiseEffect, Pass, ToneMappingEffect, ToneMappingMode, VignetteEffect,
} from "postprocessing";

/** The dream: the picture swims, colours go soft and pastel. */
class DreamEffect extends Effect {
  constructor() {
    super("DreamEffect", /* glsl */ `
      uniform float uAmount;
      void mainUv(inout vec2 uv) {
        uv += uAmount * 0.007 * vec2(sin(uv.y * 17.0 + time * 1.3), cos(uv.x * 13.0 + time * 1.05));
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = inputColor.rgb;
        vec3 soft = c * vec3(1.06, 0.98, 1.12) + vec3(0.02, 0.015, 0.035);
        float vig = smoothstep(0.9, 0.3, distance(uv, vec2(0.5)));
        outputColor = vec4(mix(c, soft * (0.75 + 0.35 * vig), uAmount), inputColor.a);
      }`, { uniforms: new Map([["uAmount", new THREE.Uniform(0)]]) });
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
        float frame = floor(time * 8.0);                     // lines redrawn eight times a second
        vec2 j = (vec2(hash(uv * 91.0 + frame), hash(uv * 37.0 - frame)) - 0.5) * texelSize * 1.2;
        vec2 o = texelSize * 1.6;
        float tl = lum(uv + j + vec2(-o.x, o.y)), t = lum(uv + j + vec2(0.0, o.y)), tr = lum(uv + j + o);
        float l = lum(uv + j - vec2(o.x, 0.0)), r = lum(uv + j + vec2(o.x, 0.0));
        float bl = lum(uv + j - o), b = lum(uv + j - vec2(0.0, o.y)), br = lum(uv + j + vec2(o.x, -o.y));
        float gx = -tl - 2.0 * l - bl + tr + 2.0 * r + br;
        float gy = -tl - 2.0 * t - tr + bl + 2.0 * b + br;
        float g = length(vec2(gx, gy));
        float edge = smoothstep(0.035, 0.16, g);
        float grain = hash(floor(uv / texelSize / 2.0) + frame * 0.01) * 0.012;
        vec3 paper = vec3(0.03, 0.026, 0.022) + grain;
        vec3 ink = vec3(0.9, 0.84, 0.74);
        outputColor = vec4(mix(inputColor.rgb, paper + ink * edge, uAmount), inputColor.a);
      }`, { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map([["uAmount", new THREE.Uniform(0)]]) });
  }
}

/** The vat: cold scanlines, a slight colour split, and a band of glitch now and then. */
class VatEffect extends Effect {
  constructor() {
    super("VatEffect", /* glsl */ `
      uniform float uAmount;
      float hash(float n) { return fract(sin(n) * 43758.5453); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        if (uAmount <= 0.0) { outputColor = inputColor; return; }
        float band = step(0.965, hash(floor(uv.y * 36.0) + floor(time * 5.0) * 7.0));
        vec2 p = uv + vec2(band * 0.012 * uAmount, 0.0);
        vec2 off = vec2(texelSize.x * 2.5 * uAmount, 0.0);
        vec3 c = vec3(texture2D(inputBuffer, p + off).r, texture2D(inputBuffer, p).g, texture2D(inputBuffer, p - off).b);
        float scan = 0.88 + 0.12 * sin(uv.y / texelSize.y * 1.6);
        c *= scan;
        c = mix(c, c * vec3(0.75, 1.0, 1.08) + vec3(0.0, 0.01, 0.015), 0.6);
        outputColor = vec4(mix(inputColor.rgb, c, uAmount), inputColor.a);
      }`, { attributes: EffectAttribute.CONVOLUTION, uniforms: new Map([["uAmount", new THREE.Uniform(0)]]) });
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
    this.needsSwap = false;
  }
  render(renderer: THREE.WebGLRenderer, inputBuffer: THREE.WebGLRenderTarget) {
    const target = this.renderToScreen ? null : inputBuffer;
    const auto = renderer.autoClear;
    if (this.split < 0) {
      this.setState(this.dreamFull);
      renderer.setRenderTarget(target); renderer.render(this.sc, this.cam);
      return;
    }
    const w = inputBuffer.width, h = inputBuffer.height, x = Math.round(this.split * w);
    // left side
    this.setState(this.dreamLeft);
    inputBuffer.scissor.set(0, 0, x, h); inputBuffer.scissorTest = true;
    renderer.setRenderTarget(target); renderer.render(this.sc, this.cam);
    // right side
    this.setState(!this.dreamLeft);
    inputBuffer.scissor.set(x, 0, w - x, h);
    renderer.setRenderTarget(target); renderer.autoClear = true; renderer.render(this.sc, this.cam);
    inputBuffer.scissorTest = false;
    renderer.autoClear = auto;
  }
}

export function buildFx(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, moon: THREE.Mesh) {
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: Math.min(4, renderer.capabilities.maxSamples) });
  const split = new SplitRenderPass(scene, camera);
  composer.addPass(split);

  const rays = new GodRaysEffect(camera, moon, { density: 0.94, decay: 0.93, weight: 0.4, exposure: 0.5, samples: 48, clampMax: 1, blur: true, resolutionScale: 0.5 });
  composer.addPass(new EffectPass(camera, rays));
  const bloom = new BloomEffect({ luminanceThreshold: 0.85, luminanceSmoothing: 0.35, intensity: 1.25, mipmapBlur: true, radius: 0.72 });
  const dream = new DreamEffect();
  composer.addPass(new EffectPass(camera, bloom, dream));
  const ink = new InkEffect();
  composer.addPass(new EffectPass(camera, ink));
  const vat = new VatEffect();
  composer.addPass(new EffectPass(camera, vat));
  const noise = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false });
  noise.blendMode.opacity.value = 0.12;
  const vignette = new VignetteEffect({ offset: 0.28, darkness: 0.72 });
  const tone = new ToneMappingEffect({ mode: ToneMappingMode.AGX });
  composer.addPass(new EffectPass(camera, tone, vignette, noise));

  const u = (e: Effect) => e.uniforms.get("uAmount")!;
  return {
    composer, split, rays, bloom, vignette,
    amounts: { dream: u(dream), ink: u(ink), vat: u(vat) },
    setSize(w: number, h: number) { composer.setSize(w, h); },
  };
}
