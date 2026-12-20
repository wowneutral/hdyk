// The picture: four Blender renders of the same room and a depth map, mixed by one fragment shader.
// Every effect in the explorable (parallax, firelight, the dream warp, the burn as you doubt things,
// the line drawing, the dark, the vat) is a uniform below, tweened by the story.

import * as THREE from "three";
import gsap from "gsap";
import realUrl from "./assets/real.jpg";
import dreamUrl from "./assets/dream.jpg";
import darkUrl from "./assets/dark.jpg";
import emptyUrl from "./assets/empty.jpg";
import depthUrl from "./assets/depth.png";

const vert = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const frag = /* glsl */ `
precision highp float;
uniform sampler2D tReal, tDream, tDark, tEmpty, tDepth;
uniform vec2 uRes, uPointer;
uniform float uImgAspect, uTime, uFocusX;
uniform float uDream, uDark, uEmpty, uLines, uVoid, uCogito, uWarp, uSplit, uSwap, uZoom, uVig, uVat, uFlicker, uParallax;
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }

// fit the 16:9 renders to any screen without stretching
vec2 cover(vec2 uv) {
  float va = uRes.x / uRes.y;
  vec2 s = va > uImgAspect ? vec2(1.0, uImgAspect / va) : vec2(va / uImgAspect, 1.0);
  // when the sides get cropped, keep the crop centred where the story is (hearth to window)
  return (uv - 0.5) * s + vec2(clamp(uFocusX, s.x * 0.5, 1.0 - s.x * 0.5), 0.5);
}

// burn from one picture to the next: a ragged edge that glows like paper catching fire
float burn(float a, vec2 uv, out float edge) {
  float n = fbm(uv * 4.0 + 3.1) * 0.85 + uv.y * 0.15;
  float t = a * 1.2 - 0.1;
  edge = smoothstep(t - 0.05, t, n) - smoothstep(t, t + 0.05, n);
  return 1.0 - smoothstep(t - 0.01, t + 0.01, n);
}

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 soft(sampler2D t, vec2 p) {
  vec2 px = 1.5 / uRes;
  return (texture2D(t, p + vec2(px.x, px.y)).rgb + texture2D(t, p - vec2(px.x, px.y)).rgb + texture2D(t, p + vec2(px.x, -px.y)).rgb + texture2D(t, p - vec2(px.x, -px.y)).rgb) * 0.25;
}

void main() {
  vec2 uv = vUv;

  // the vat: the room shrinks to a lit pane floating in the dark
  float k = mix(1.0, 0.46, uVat);
  vec2 vuv = (uv - 0.5) / k + 0.5;
  vuv.y += uVat * 0.04 * sin(uTime * 0.6) * 0.2;
  float inside = step(0.0, vuv.x) * step(vuv.x, 1.0) * step(0.0, vuv.y) * step(vuv.y, 1.0);

  vec2 iuv = cover(vuv);
  // a very slow breath, so the still never looks frozen
  float breathe = 1.0 + 0.012 * (0.5 + 0.5 * sin(uTime * 0.21));
  iuv = (iuv - vec2(0.6, 0.5)) / (uZoom * breathe) + vec2(0.6, 0.5);
  float d = texture2D(tDepth, iuv).r;                       // 1 near, 0 far
  iuv += uPointer * uParallax * (d - 0.45) * 0.009;            // near things move more than far ones
  iuv += uWarp * 0.005 * vec2(sin(iuv.y * 22.0 + uTime * 1.4), cos(iuv.x * 17.0 + uTime * 1.1));

  vec3 real = texture2D(tReal, iuv).rgb;
  vec3 dream = texture2D(tDream, iuv + uWarp * 0.002 * vec2(1.0, 0.0)).rgb;
  vec3 dark = texture2D(tDark, iuv).rgb;
  vec3 empty = texture2D(tEmpty, iuv).rgb;

  // firelight breathes: warm pixels brighten and dim a little
  float warm = smoothstep(0.08, 0.45, real.r - real.b) * smoothstep(0.15, 0.6, luma(real));
  float flick = (noise(vec2(uTime * 3.1, 0.0)) - 0.5) * 0.16 + (noise(vec2(uTime * 7.3, 4.0)) - 0.5) * 0.08;
  real *= 1.0 + uFlicker * warm * flick;

  vec3 col = mix(real, dream, uDream);

  // the dream test: two rooms side by side, a thin rule between them
  if (uSplit >= 0.0) {
    bool left = uv.x < uSplit;
    vec3 a = uSwap > 0.5 ? dream : real;
    vec3 b = uSwap > 0.5 ? real : dream;
    col = left ? a : b;
    col = mix(col, vec3(0.94, 0.9, 0.82), 1.0 - smoothstep(0.0, 1.5 / uRes.x, abs(uv.x - uSplit)));
    // a round grip on the divider so it reads as something you can drag
    vec2 gp = (uv - vec2(uSplit, 0.5)) * uRes / uRes.y;
    float gr = length(gp);
    col = mix(col, vec3(0.08, 0.07, 0.06), smoothstep(0.024, 0.022, gr) * 0.85);
    col = mix(col, vec3(0.94, 0.9, 0.82), smoothstep(0.0025, 0.0, abs(gr - 0.023)));
    float arrows = step(abs(gp.y), 0.006 - abs(abs(gp.x) - 0.009) * 0.9) * step(0.004, abs(gp.x)) * step(abs(gp.x), 0.015);
    col = mix(col, vec3(0.94, 0.9, 0.82), arrows);
  }

  float e1, e2;
  float b1 = burn(uDark, iuv, e1);
  col = mix(col, dark, b1);
  col += e1 * vec3(1.0, 0.45, 0.12) * 1.6 * step(0.001, uDark) * step(uDark, 0.999);
  float b2 = burn(uEmpty, iuv + 0.37, e2);
  col = mix(col, empty, b2);
  col += e2 * vec3(1.0, 0.45, 0.12) * 1.6 * step(0.001, uEmpty) * step(uEmpty, 0.999);

  // colours and shapes doubted: only the edges of things remain, drawn in pale lines
  if (uLines > 0.0) {
    vec2 px = 1.0 / uRes;
    float gx = 0.0, gy = 0.0;
    for (int i = -1; i <= 1; i++) {
      float o = float(i) * 1.5;
      gx += luma(soft(tReal, iuv + vec2(1.5, o) * px)) - luma(soft(tReal, iuv + vec2(-1.5, o) * px));
      gy += luma(soft(tReal, iuv + vec2(o, 1.5) * px)) - luma(soft(tReal, iuv + vec2(o, -1.5) * px));
      gx += (texture2D(tDepth, iuv + vec2(1.5, o) * px).r - texture2D(tDepth, iuv + vec2(-1.5, o) * px).r) * 6.0;
      gy += (texture2D(tDepth, iuv + vec2(o, 1.5) * px).r - texture2D(tDepth, iuv + vec2(o, -1.5) * px).r) * 6.0;
    }
    // what's left of the room is its outline: edges of the remembered room, drawn faintly
    float g = length(vec2(gx, gy)) / max(0.04, luma(soft(tReal, iuv)) + 0.12);
    float edge = smoothstep(0.22, 0.7, g);
    float paperGrain = noise(uv * uRes * 0.5) * 0.04;
    vec3 drawing = vec3(0.035, 0.03, 0.026) + paperGrain + edge * vec3(0.82, 0.76, 0.66);
    col = mix(col, drawing, uLines);
  }

  // the dark, and then the one light left: you, thinking
  col = mix(col, vec3(0.0), uVoid);
  float r = length((uv - 0.5) * vec2(uRes.x / uRes.y, 1.0));
  float pulse = 0.85 + 0.15 * sin(uTime * 2.0);
  col += uCogito * (vec3(1.0, 0.78, 0.5) * 0.0006 / (r * r + 0.00006) * pulse + vec3(0.6, 0.28, 0.1) * exp(-r * 9.0) * 0.18);

  // the vat: outside the pane it is dark, with a faint cold scan
  if (uVat > 0.0) {
    vec3 outside = vec3(0.01, 0.012, 0.016) + vec3(0.03, 0.05, 0.07) * smoothstep(0.6, 0.0, abs(uv.y - 0.5)) * 0.4;
    outside += vec3(0.02, 0.04, 0.05) * step(0.985, fract(uv.y * uRes.y / 3.0)) * 0.6;
    float frame = (1.0 - inside);
    vec2 dEdge = max(abs(vuv - 0.5) - 0.5, 0.0) * k;
    float dist = length(dEdge * vec2(uRes.x / uRes.y, 1.0));
    outside += vec3(0.12, 0.3, 0.4) * exp(-dist * 22.0) * 0.5;
    // wires: thin lines hanging from the bottom of the pane
    float wx = (uv.x - 0.5) * uRes.x / uRes.y;
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float x0 = (fi - 2.0) * 0.09 * k + 0.012 * sin(uv.y * 9.0 + fi * 1.7 + uTime * 0.4);
      float w = 1.0 - smoothstep(0.0, 1.6 / uRes.y, abs(wx - x0) - 0.0008);
      outside += vec3(0.05, 0.11, 0.14) * w * step(uv.y, 0.5 - 0.5 * k) * 1.4;
    }
    col = mix(col, outside, frame * uVat);
    // a thin glowing rim around the pane
    float rim = inside * (1.0 - smoothstep(0.0, 0.006, min(min(vuv.x, 1.0 - vuv.x), min(vuv.y, 1.0 - vuv.y))));
    col += rim * vec3(0.4, 0.7, 0.9) * 0.6 * uVat;
  }

  // vignette and film grain
  vec2 q = uv - 0.5;
  col *= 1.0 - dot(q, q) * (0.9 + uVig * 2.2);
  col += (hash(uv * uRes + fract(uTime) * 100.0) - 0.5) * 0.035;
  gl_FragColor = vec4(col, 1.0);
}
`;

export type U = {
  uDream: number; uDark: number; uEmpty: number; uLines: number; uVoid: number; uCogito: number;
  uWarp: number; uSplit: number; uSwap: number; uZoom: number; uVig: number; uVat: number; uFlicker: number; uParallax: number;
};

export class Picture {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mat: THREE.ShaderMaterial;
  private target = new THREE.Vector2();
  private canvas: HTMLCanvasElement;
  private reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  splitDrag = false;
  onSplit: (x: number) => void = () => {};

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;   // the renders are already display-ready
    const blank = new THREE.Texture();
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag,
      uniforms: {
        tReal: { value: blank }, tDream: { value: blank }, tDark: { value: blank }, tEmpty: { value: blank }, tDepth: { value: blank },
        uRes: { value: new THREE.Vector2(1, 1) }, uPointer: { value: new THREE.Vector2() }, uImgAspect: { value: 16 / 9 }, uTime: { value: 0 },
        uDream: { value: 0 }, uDark: { value: 0 }, uEmpty: { value: 0 }, uLines: { value: 0 }, uVoid: { value: 0 }, uCogito: { value: 0 },
        uFocusX: { value: 0.64 }, uWarp: { value: 0 }, uSplit: { value: -1 }, uSwap: { value: 0 }, uZoom: { value: 1 }, uVig: { value: 0 }, uVat: { value: 0 },
        uFlicker: { value: 1 }, uParallax: { value: 1 },
      },
    });
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat));
    new ResizeObserver(() => this.resize()).observe(canvas);
    window.addEventListener("pointermove", (e) => {
      const r = canvas.getBoundingClientRect();
      const cl = (v: number) => Math.max(-1, Math.min(1, v));
      this.target.set(cl(((e.clientX - r.left) / r.width) * 2 - 1), cl(-(((e.clientY - r.top) / r.height) * 2 - 1)));
    });
    // dragging the divider in the dream test
    canvas.addEventListener("pointerdown", (e) => { if (this.u.uSplit.value >= 0 && canvas.classList.contains("drag")) { this.splitDrag = true; this.dragTo(e); } });
    window.addEventListener("pointermove", (e) => { if (this.splitDrag) this.dragTo(e); });
    window.addEventListener("pointerup", () => (this.splitDrag = false));
  }

  private dragTo(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    const x = Math.min(0.95, Math.max(0.05, (e.clientX - r.left) / r.width));
    this.u.uSplit.value = x;
    this.onSplit(x);
  }

  get u() { return this.mat.uniforms as unknown as Record<keyof U | "uTime" | "uPointer" | "uRes", { value: any }>; }

  async load() {
    const tl = new THREE.TextureLoader();
    const load = (url: string) => tl.loadAsync(url).then((t) => { t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; });
    const [real, dream, dark, empty, depth] = await Promise.all([realUrl, dreamUrl, darkUrl, emptyUrl, depthUrl].map(load));
    Object.assign(this.mat.uniforms, {
      tReal: { value: real }, tDream: { value: dream }, tDark: { value: dark }, tEmpty: { value: empty }, tDepth: { value: depth },
    });
    this.resize();
    this.renderer.setAnimationLoop((t) => this.frame(t));
  }

  /** Tween any mix of uniforms. Reduced motion makes every change instant. */
  to(vals: Partial<U>, duration = 1.6, ease = "power2.inOut") {
    const d = this.reduce.matches ? 0.001 : duration;
    const tl = gsap.timeline();
    for (const [k, v] of Object.entries(vals)) tl.to(this.u[k as keyof U], { value: v, duration: d, ease }, 0);
    return tl;
  }

  set(vals: Partial<U>) { for (const [k, v] of Object.entries(vals)) this.u[k as keyof U].value = v; }

  private resize() {
    const r = this.canvas.getBoundingClientRect();
    this.renderer.setSize(Math.max(1, r.width), Math.max(1, r.height), false);
    this.u.uRes.value = new THREE.Vector2(r.width * this.renderer.getPixelRatio(), r.height * this.renderer.getPixelRatio());
  }

  private frame(t: number) {
    const still = this.reduce.matches;
    this.u.uTime.value = still ? 0 : t / 1000;
    const p = this.u.uPointer.value as THREE.Vector2;
    p.lerp(still ? new THREE.Vector2() : this.target, 0.05);
    this.renderer.render(this.scene, this.cam);
  }
}
