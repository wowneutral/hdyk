// The way out from the sun to the middle of the galaxy, for "I think": other kinds of star, a nebula, the galaxy,
// and the black hole inside it. The nebula and the galaxy are photographs from the Hubble, Webb and ESO telescopes,
// cut apart and given depth, so the camera can move through them. The stars, the gas round the nebula and the black
// hole are worked out by shaders. Each place has its own scale, and the film moves from one to the next where a
// veil of gas, the dark, or a flood of light covers the join.

import * as THREE from "three";
import { makeGlare } from "./sunfilm";
import { LOOK_DIR, makeVeil, noiseBlock } from "./veil";
import { makeHole } from "./hole";
import { album, letGo, type Album } from "./pictures";
import { small } from "./tidy";

const BASE = import.meta.env.BASE_URL;
const V3 = THREE.Vector3;
export const step5 = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * t * (t * (6 * t - 15) + 10); };
export const ease3 = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** A smooth path through a list of moments: [time, numbers...]. It has no corners, so the camera never jerks. */
export function path(keys: number[][]) {
  const n = keys.length, w = keys[0].length - 1, m = keys.map((_, i) => Array.from({ length: w }, (_, k) => { if (i === 0 || i === n - 1) return 0; const a = keys[i - 1], b = keys[i], c = keys[i + 1], l = (b[k + 1] - a[k + 1]) / (b[0] - a[0]), r = (c[k + 1] - b[k + 1]) / (c[0] - b[0]); return l * r <= 0 ? 0 : (3 * l * r) / Math.max(Math.abs(l) + Math.abs(r) + Math.max(Math.abs(l), Math.abs(r)), 1e-9) * Math.sign(l) * 1; }));
  return (t: number) => {
    if (t <= keys[0][0]) return keys[0].slice(1); if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
    let i = 0; while (t > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], h = b[0] - a[0], s = (t - a[0]) / h, s2 = s * s, s3 = s2 * s;
    return Array.from({ length: w }, (_, k) => (2 * s3 - 3 * s2 + 1) * a[k + 1] + (s3 - 2 * s2 + s) * h * m[i][k] + (-2 * s3 + 3 * s2) * b[k + 1] + (s3 - s2) * h * m[i + 1][k]);
  };
}
const GLOW = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false } as const;
const OVER = { ...GLOW, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
const look = (t: THREE.Texture, srgb: boolean) => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = srgb ? 8 : 1; return t; };
const picture = (book: Album, n: string, srgb = true) => book.loadAsync(`deep/${n}`).then((t) => look(t, srgb));
/** How deep each part of a photograph lies: small files, the same for everyone. */
const depths = (n: string) => new THREE.TextureLoader().loadAsync(`${BASE}tex/deep/${n}`).then((t) => look(letGo(t), false));

// ====================================================================== other suns

type Kind = { r: number; cool: number[]; warm: number[]; hot: number[]; cell: number; fuzz: number; halo: number; gain: number; contrast: number; soft: number };
const KINDS: Record<string, Kind> = {
  // a red supergiant: enormous, cool, and boiling so hard that only a few huge cells cover all of it
  giant: { r: 7.4, cool: [0.26, 0.018, 0.002], warm: [0.92, 0.125, 0.014], hot: [2.3, 0.70, 0.15], cell: 0.42, fuzz: 0.055, halo: 0.30, gain: 1.25, contrast: 1.15, soft: 0.04 },
  // a blue giant: small beside it, and so hot that it is nearly all glare
  blue: { r: 2.5, cool: [1.6, 2.3, 4.2], warm: [2.6, 3.6, 5.6], hot: [5.0, 6.0, 7.5], cell: 0.9, fuzz: 0.012, halo: 0.95, gain: 1.25, contrast: 0.8, soft: 0.02 },
  // an orange star that is being pulled apart by the small white one beside it
  donor: { r: 7.2, cool: [0.36, 0.055, 0.005], warm: [1.55, 0.42, 0.055], hot: [3.0, 1.35, 0.38], cell: 1.25, fuzz: 0.02, halo: 0.36, gain: 1.1, contrast: 1.15, soft: 0.018 },
};
const STAR_F = /* glsl */ `precision highp sampler3D;
uniform sampler3D tNoise; uniform float uTime, uAmt, uCell, uFuzz, uHalo, uGain, uContrast, uSoft, uSeed; uniform vec3 uCool, uWarm, uHot; uniform mat3 uTurn; varying vec2 vP;
void main(){
  float r = length(vP) + 1e-4; vec2 d = vP / r;
  float R = 1.0 + uFuzz * (texture(tNoise, vec3(d * 0.33 + uSeed, uTime * 0.006)).r + 0.5 * texture(tNoise, vec3(d * 0.9, uTime * 0.011 + uSeed)).r - 0.75);
  float solid = smoothstep(R, R - max(fwidth(r) * 1.6, uSoft), r); vec3 col = vec3(0.0);
  if (solid > 0.001) {
    float k = min(1.0, r / R), z = sqrt(max(0.0, 1.0 - k * k)); vec3 q = uTurn * vec3(d * k, z) * uCell + uSeed;
    vec3 w = vec3(texture(tNoise, q * 0.6 + uTime * 0.004).r, texture(tNoise, q * 0.6 + 0.37).r, texture(tNoise, q * 0.6 + 0.71).r) - 0.5;
    // big cells, smaller cells inside them, and grains inside those; threads of cooler gas run along the joins
    float v = texture(tNoise, q + w * 0.16 + vec3(0.0, 0.0, uTime * 0.007)).g * 0.36 + texture(tNoise, q * 2.7 + w * 0.30 - uTime * 0.009).g * 0.29 + texture(tNoise, q * 6.7 + w * 0.5 + uTime * 0.013).g * 0.21 + texture(tNoise, q * 15.0 + w * 0.8).g * 0.14;
    v -= 0.10 * pow(texture(tNoise, q * 1.7 + w * 0.35 + 0.5).b, 4.0);
    v = pow(smoothstep(0.16, 0.80, v), uContrast);
    col = mix(uCool, uWarm, smoothstep(0.0, 0.55, v)); col = mix(col, uHot, smoothstep(0.45, 1.0, v));
    col *= mix(0.22, 1.0, pow(z, 0.6));                                       // the edge is seen through more of its cooler skin
  }
  float o = max(0.0, r / R - 1.0), rays = 0.45 + 1.1 * texture(tNoise, vec3(d * 0.8 + uSeed, uTime * 0.005 - r * 0.03)).b;
  vec3 halo = uWarm * uHalo * (exp(-o * 6.5) * 0.75 * rays + 0.10 * exp(-o * 1.7)) * smoothstep(3.0, 1.9, r);
  gl_FragColor = vec4((col * solid + halo * (1.0 - solid)) * uGain * uAmt, solid * uAmt);
}`;
function makeStar(k: Kind, tNoise: THREE.Data3DTexture, seed: number, order: number) {
  const u = { tNoise: { value: tNoise }, uTime: { value: 0 }, uAmt: { value: 0 }, uCell: { value: k.cell }, uFuzz: { value: k.fuzz }, uHalo: { value: k.halo }, uGain: { value: k.gain }, uContrast: { value: k.contrast }, uSoft: { value: k.soft }, uSeed: { value: seed }, uCool: { value: new V3(...k.cool) }, uWarm: { value: new V3(...k.warm) }, uHot: { value: new V3(...k.hot) }, uTurn: { value: new THREE.Matrix3() } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShaderMaterial({ uniforms: u, vertexShader: `varying vec2 vP; void main(){ vP = position.xy; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mv.xy += position.xy * ${k.r.toFixed(3)}; gl_Position = projectionMatrix * mv; }`, fragmentShader: STAR_F, ...OVER }));
  mesh.frustumCulled = false; mesh.renderOrder = order; mesh.visible = false;
  const m4 = new THREE.Matrix4();
  return { mesh, r: k.r, set(amt: number, t: number) { u.uAmt.value = amt; mesh.visible = amt > 0.001; u.uTime.value = t; u.uTurn.value.setFromMatrix4(m4.makeRotationFromEuler(new THREE.Euler(0.4, t * 0.02 + seed, 0.2))); } };
}

/** The ring of stolen gas round the small white star, and the stream that feeds it, drawn in the plane they orbit in. */
function makeFeast(tNoise: THREE.Data3DTexture, donorAt: number, order: number) {
  const u = { tNoise: { value: tNoise }, uTime: { value: 0 }, uAmt: { value: 0 }, uD: { value: donorAt } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, ...GLOW, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uD; varying vec2 vP; void main(){ vP = vec2(position.x * uD * 0.86 + uD * 0.36, position.y * uD * 0.62); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 0.0, 1.0); }`,
    fragmentShader: `precision highp sampler3D; uniform sampler3D tNoise; uniform float uTime, uAmt, uD; varying vec2 vP;
      void main(){ vec2 p = vP / uD; float r = length(p), a = atan(p.y, p.x) / 6.2831853, R = 0.30;
        float s = texture(tNoise, vec3(r * 5.0, (a + uTime * 0.045 / (0.2 + r * 3.0)) * 2.0, 0.3)).r * 0.6 + texture(tNoise, vec3(r * 14.0, (a + uTime * 0.06 / (0.2 + r * 3.0)) * 5.0, 0.7)).b * 0.5;
        float ring = smoothstep(0.018, 0.04, r) * smoothstep(R, R * 0.35, r + (0.5 - s) * 0.12); float heat = pow(clamp(1.0 - r / R, 0.0, 1.0), 1.6);
        vec3 c = mix(vec3(1.0, 0.30, 0.06), vec3(1.4, 1.35, 1.6), heat) * ring * (0.18 + 1.5 * s * s) * (0.7 + 5.0 * heat);
        // the stream leaves the big star, falls inwards, is carried ahead by its own orbit and strikes the ring
        float best = 9.0, at = 0.0; vec2 A = vec2(0.70, 0.0), B = vec2(0.44, -0.03), C = vec2(0.13, -0.27); for (int i = 0; i <= 22; i++) { float k = float(i) / 22.0; vec2 q = mix(mix(A, B, k), mix(B, C, k), k); float d = distance(p, q); if (d < best) { best = d; at = k; } }
        float w = mix(0.045, 0.014, at), flow = texture(tNoise, vec3(at * 1.6 - uTime * 0.05, best * 9.0, 0.2)).r; float str = exp(-best * best / (w * w)) * (0.35 + 1.1 * flow) * smoothstep(0.0, 0.12, at) * smoothstep(1.0, 0.9, at);
        c += mix(vec3(1.5, 0.48, 0.10), vec3(2.0, 1.1, 0.55), at) * str * 1.3; c += vec3(2.2, 2.0, 2.4) * exp(-distance(p, C) * 34.0) * 0.5;
        gl_FragColor = vec4(c * uAmt, 1.0); }` }));
  mesh.frustumCulled = false; mesh.renderOrder = order; mesh.visible = false;
  return { mesh, set(amt: number, t: number) { u.uAmt.value = amt; u.uTime.value = t; mesh.visible = amt > 0.001; } };
}

// ====================================================================== the nebula

/** A photograph with depth: a fine sheet pushed towards the camera wherever the picture is nearer. */
function makeRelief(tex: THREE.Texture, z: THREE.Texture, o: { w: number; h: number; depth: number; eye: number; nx: number; ny: number; gain: number; order: number; /** how much of each side, and of the foot, fades away */ side?: number; foot?: number }) {
  const u = { tMap: { value: tex }, tZ: { value: z }, uAmt: { value: 0 }, uDepth: { value: o.depth }, uEye: { value: o.eye }, uGain: { value: o.gain }, uHaze: { value: 0 }, uHazeC: { value: new V3(0.03, 0.09, 0.13) }, uKey: { value: new V3(0, 3, 2) }, uSide: { value: o.side ?? 0 }, uFoot: { value: o.foot ?? 0.001 }, uWH: { value: new THREE.Vector2(o.w, o.h) } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.h, o.nx, o.ny), new THREE.ShaderMaterial({ uniforms: u, ...OVER,
    // seen from `eye` it is exactly the photograph; from anywhere else the parts slide against each other
    vertexShader: `uniform sampler2D tZ; uniform float uDepth, uEye; varying vec2 vUv; varying float vD; varying vec3 vP; void main(){ vUv = uv; float z = textureLod(tZ, uv, 0.0).r * uDepth; vP = vec3(position.xy * (uEye - z) / uEye, z); vec4 mv = modelViewMatrix * vec4(vP, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D tMap, tZ; uniform vec2 uWH; uniform float uAmt, uGain, uHaze, uSide, uFoot, uDepth; uniform vec3 uHazeC, uKey; varying vec2 vUv; varying float vD; varying vec3 vP;
      void main(){ vec4 t = texture2D(tMap, vUv); 
        // which way the surface faces, read from the depth itself and a little smoothed. Read from the sheet, every small square of it would show
        vec2 e = vec2(0.006, 0.0); float gx = 0.0, gy = 0.0; for (float i = -1.0; i <= 1.0; i++) { vec2 o = vec2(0.0, i * 0.006); gx += textureLod(tZ, vUv + e.xy + o, 0.0).r - textureLod(tZ, vUv - e.xy + o, 0.0).r; gy += textureLod(tZ, vUv + e.yx + o.yx, 0.0).r - textureLod(tZ, vUv - e.yx + o.yx, 0.0).r; }
        vec3 n = normalize(vec3(-vec2(gx, gy) / 3.0 * uDepth / (0.012 * uWH), 1.0));
        vec3 c = t.rgb; float l = dot(c, vec3(0.3, 0.55, 0.15)); c = max(vec3(0.0), mix(vec3(l), c, 1.28)) * uGain; c *= 0.45 + 1.15 * smoothstep(0.0, 0.32, l) + 1.7 * smoothstep(0.35, 0.85, l);   // deepen the shadows, let the lit edges burn
        float k = dot(n, normalize(uKey - vP)); c *= 0.72 + 0.55 * max(0.0, k);
        c = mix(c, uHazeC, 1.0 - exp(-max(0.0, vD - 2.0) * uHaze)); float a = t.a * uAmt * smoothstep(0.25, 1.1, vD) * smoothstep(0.0, uFoot, vUv.y); if (uSide > 0.0) a *= smoothstep(0.0, uSide, vUv.x) * smoothstep(1.0, 1.0 - uSide, vUv.x); gl_FragColor = vec4(c * a, a); }` }));
  mesh.frustumCulled = false; mesh.renderOrder = o.order; mesh.visible = false;
  return { mesh, u, set(amt: number) { u.uAmt.value = amt; mesh.visible = amt > 0.001; } };
}

// the loose gas between the camera and the nebula: real volume, lit from the young stars above
const GAS_F = /* glsl */ `
uniform sampler3D tNoise; uniform float uAmt, uFar, uClose, uThin; uniform vec3 uKey;
${LOOK_DIR}
float gas(vec3 p){
  float ax = length((p.xy - vec2(0.15, 0.95 + 0.055 * p.z)) * vec2(0.56, 1.0)), open = mix(0.55 + 0.13 * p.z, 0.0, uClose);         // a clear way through, along the path of the camera
  float env = smoothstep(open, open + 2.4 + 0.20 * p.z, ax); vec3 q = p + vec3(0.0, uTime * 0.012, 0.0);
  float banks = texture(tNoise, q * 0.043 + 0.21).r, n = texture(tNoise, q * 0.13).g * 0.56 + texture(tNoise, q * 0.31 + 0.31).g * 0.28 + texture(tNoise, q * 0.77 + 0.73).g * 0.16;      // great banks, worn away by smaller and smaller billows
  return smoothstep(0.0, 0.34, banks * 0.62 + env * 0.62 - (1.0 - n) * 0.74 - 0.30 - uThin) * (0.15 + env)
    * smoothstep(-0.9, 1.3, p.y + mix(9.0, -1.0 + 0.02 * p.z, smoothstep(1.0, 4.5, p.z)) - 0.10 * max(0.0, abs(p.x) - 7.0));                  // it lies along the top of the ridge, and leaves the slope clear
}
void main(){
  vec3 rd = lookDir(), ro = uCam, col = vec3(0.0); float T = 1.0, dt = uFar / 34.0, t = 0.12 + dt * grain(gl_FragCoord.xy);
  for (int i = 0; i < 34; i++) {
    vec3 p = ro + rd * t; if (t > uFar || p.z < 0.9) break;
    float d = gas(p) * smoothstep(0.1, 1.4, t);
    if (d > 0.004) {
      vec3 L = uKey - p; float ld = length(L); L /= ld; float s = gas(p + L * 0.45) + gas(p + L * 1.1) * 0.8, lit = exp(-s * 2.1);
      float low = smoothstep(1.6, -1.6, p.y - 0.06 * p.z + 0.4 * sin(p.x * 0.8));
      vec3 warm = mix(vec3(0.10, 0.022, 0.006), vec3(1.15, 0.40, 0.10), lit), cold = mix(vec3(0.006, 0.022, 0.042), vec3(0.11, 0.42, 0.58), lit);
      vec3 c = mix(cold, warm, low) * (0.16 + 1.5 * lit * lit) * (1.0 + 1.6 / (1.0 + ld * ld * 0.12)); float a = 1.0 - exp(-d * 1.25 * dt);
      col += T * c * a * 0.62; T *= 1.0 - a; if (T < 0.02) break;
    }
    t += dt;
  }
  frag = vec4(col, 1.0 - T) * uAmt;
}`;

/** Stars with the cross of light a telescope draws round the bright ones. */
function makeSparkles(list: { p: THREE.Vector3; s: number; c: THREE.Color }[], px: { value: number }, order: number, lanes = 4) {
  const N = list.length, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), siz = new Float32Array(N); list.forEach((v, i) => { pos.set([v.p.x, v.p.y, v.p.z], i * 3); col.set([v.c.r, v.c.g, v.c.b], i * 3); siz[i] = v.s; });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aCol", new THREE.BufferAttribute(col, 3)); g.setAttribute("aSize", new THREE.BufferAttribute(siz, 1));
  const u = { uAmt: { value: 0 }, uPx: px, uTime: { value: 0 } };
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, ...GLOW, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 aCol; attribute float aSize; uniform float uPx, uAmt, uTime; varying vec3 vC; varying float vS; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float s = aSize * uPx * 260.0 / -mv.z; gl_PointSize = clamp(s, 1.5 * uPx, 120.0 * uPx); vS = gl_PointSize / uPx; vC = aCol * uAmt * min(1.0, s / (1.5 * uPx)) * smoothstep(0.3, 1.6, -mv.z) * (0.9 + 0.1 * sin(uTime * 2.0 + position.x * 31.0)); }`,
    fragmentShader: `varying vec3 vC; varying float vS; void main(){ vec2 p = gl_PointCoord - 0.5; float r = length(p), big = smoothstep(9.0, 26.0, vS); float core = exp(-r * r * mix(26.0, 420.0, big)) * mix(1.0, 3.4, big) + big * 0.10 * exp(-r * 9.0);
        vec2 q = ${lanes === 6 ? "p" : "mat2(0.7071, -0.7071, 0.7071, 0.7071) * p"}; float sp = exp(-abs(q.x) * 95.0) * exp(-abs(q.y) * 9.0) + exp(-abs(q.y) * 95.0) * exp(-abs(q.x) * 9.0); core += big * sp * 0.75; gl_FragColor = vec4(vC * core * smoothstep(0.5, 0.34, r), 1.0); }` }));
  m.frustumCulled = false; m.renderOrder = order; m.visible = false;
  return { mesh: m, set(amt: number, t: number) { u.uAmt.value = amt; u.uTime.value = t; m.visible = amt > 0.001; } };
}

async function makeNebula(book: Album, tNoise: THREE.Data3DTexture, px: { value: number }) {
  const [pT, pZ, sky, cT, cZ, st] = await Promise.all([picture(book, "pillars.webp"), depths("pillars_z.png"), picture(book, "pillars_sky.webp"), picture(book, "cliffs.webp"), depths("cliffs_z.png"), fetch(`${BASE}tex/deep/pillar_stars.json`).then((r) => r.json() as Promise<number[][]>)]);
  const group = new THREE.Group(), EYE = 6.5, W = 3.83, H = 4;
  const k = small ? 0.5 : 1;
  // a wide glow behind everything, so the picture has no edge
  const uB = { tNoise: { value: tNoise }, uAmt: { value: 0 }, uTime: { value: 0 } };
  const back = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), new THREE.ShaderMaterial({ uniforms: uB, ...GLOW, blending: THREE.AdditiveBlending, vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `precision highp sampler3D; uniform sampler3D tNoise; uniform float uAmt; varying vec3 vP; void main(){ vec2 p = vP.xy; vec3 q = vec3(p * 0.021, 0.2); float w = texture(tNoise, q * 0.8 + 0.4).r - 0.5; float n = texture(tNoise, q + w * 0.12).g * 0.55 + texture(tNoise, q * 2.4 + w * 0.3 + 0.2).r * 0.30 + texture(tNoise, q * 5.6 + w * 0.5).b * 0.15;
      float r = length((p - vec2(1.0, 1.5)) * vec2(0.062, 0.10)); float g = exp(-r * r * 1.5) + 0.22 * exp(-r * r * 0.28); vec3 c = mix(vec3(0.020, 0.045, 0.10), vec3(0.035, 0.20, 0.30), smoothstep(0.35, 0.8, n)); c = mix(c, vec3(0.17, 0.075, 0.12), smoothstep(0.55, 0.9, texture(tNoise, q * 0.7 + 0.6).r) * 0.75);
      gl_FragColor = vec4(c * g * (0.25 + 1.25 * n * n) * uAmt, 1.0); }` }));
  back.position.z = -9; back.renderOrder = 2; back.frustumCulled = false; group.add(back);
  // the sky of the photograph, further away than its pillars, and larger by just enough to line up
  const zs = -4.5, sc = (EYE - zs) / EYE, uS = { tMap: { value: sky }, uAmt: { value: 0 } };
  const behind = new THREE.Mesh(new THREE.PlaneGeometry(W * sc, H * sc), new THREE.ShaderMaterial({ uniforms: uS, ...GLOW, blending: THREE.AdditiveBlending, vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D tMap; uniform float uAmt; varying vec2 vUv; void main(){ vec3 c = texture2D(tMap, vUv).rgb; vec2 e = abs(vUv - 0.5) * 2.0; float f = smoothstep(1.0, 0.45, e.x) * smoothstep(1.0, 0.5, e.y); f *= f; c = c * 1.05 + c * smoothstep(0.12, 0.5, c.b) * 1.1; gl_FragColor = vec4(c * f * uAmt, 1.0); }` }));
  behind.position.z = zs; behind.renderOrder = 3; behind.frustumCulled = false; group.add(behind);
  const pillars = makeRelief(pT, pZ, { w: W, h: H, depth: 1.5, eye: EYE, nx: Math.round(300 * k), ny: Math.round(312 * k), gain: 1.45, order: 6, foot: 0.16 }); pillars.u.uKey.value.set(-0.2, 3.4, 1.2); group.add(pillars.mesh);
  const cliffs = makeRelief(cT, cZ, { w: 31, h: 31 * (1902 / 4096), depth: 11, eye: 34, nx: Math.round(420 * k), ny: Math.round(196 * k), gain: 0.86, order: 9, side: 0.09 }); cliffs.mesh.position.set(-4.6, -3.5, 2.6); cliffs.mesh.rotation.x = -0.16; cliffs.u.uKey.value.set(0, 14, 7); group.add(cliffs.mesh);
  // the photograph's own stars, put back at their own distances
  const R = mulberry(5), pink = new THREE.Color(1.0, 0.62, 0.5), white = new THREE.Color(1, 0.95, 0.9), blue = new THREE.Color(0.7, 0.82, 1.0);
  const list = st.map(([x, y, s]) => { const z = -4.2 + 5.2 * Math.pow(R(), 1.6), q = (EYE - z) / EYE; return { p: new V3((x - 0.5) * W * q, (0.5 - y) * H * q, z), s: 0.010 + 0.00034 * s * (0.6 + R()), c: (R() < 0.6 ? pink : R() < 0.5 ? white : blue).clone().multiplyScalar(0.5 + 0.006 * s) }; });
  for (let i = 0; i < 900; i++) { const z = -8 + 7 * R(); list.push({ p: new V3((R() - 0.5) * 46, (R() - 0.42) * 26, z), s: 0.012 + 0.05 * Math.pow(R(), 7), c: (R() < 0.35 ? pink : R() < 0.5 ? white : blue).clone().multiplyScalar(0.4 + R()) }); }
  const near = Array.from({ length: 26 }, () => ({ p: new V3((R() - 0.5) * 16, 0.6 + R() * 6, 1 + R() * 9), s: 0.05 + 0.13 * Math.pow(R(), 3), c: (R() < 0.5 ? white : R() < 0.5 ? blue : pink).clone().multiplyScalar(1.2) }));
  const far = makeSparkles(list, px, 5), close = makeSparkles(near, px, 11); group.add(far.mesh, close.mesh);
  const gas = makeVeil({ scale: small ? 0.26 : 0.36, order: 12, fragment: GAS_F, uniforms: { tNoise: { value: tNoise }, uAmt: { value: 0 }, uFar: { value: 14 }, uClose: { value: 0 }, uThin: { value: 0 }, uKey: { value: new V3(0.4, 4.6, 3.0) } } });
  return { group, pillars, cliffs, gas, set(amt: number, t: number) { uB.uAmt.value = amt; uS.uAmt.value = amt * 0.9; pillars.set(amt); cliffs.set(amt); far.set(amt, t); close.set(amt, t); back.visible = behind.visible = amt > 0.001; } };
}
const mulberry = (a: number) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ====================================================================== the galaxy

// The photograph says how bright each place is and what colour; the shader gives it thickness: a thin sheet of stars,
// a thinner one of dust inside it that hides what is behind, and a round swelling of old yellow stars in the middle.
const GALAXY_F = /* glsl */ `
uniform sampler2D tGal, tDust; uniform sampler3D tNoise; uniform float uAmt;
${LOOK_DIR}
void main(){
  vec3 rd = lookDir(), ro = uCam, col = vec3(0.0); const float S = 0.17; float T = 1.0, ry = abs(rd.y) < 1e-4 ? 1e-4 : rd.y;
  float ta = (-S - ro.y) / ry, tb = (S - ro.y) / ry, t0 = max(0.0, min(ta, tb)), t1 = max(ta, tb);
  // and no further out than the disc goes
  float a = dot(rd.xz, rd.xz), b = dot(ro.xz, rd.xz), c = dot(ro.xz, ro.xz) - 1.0, q = b * b - a * c; if (q < 0.0 || t1 <= 0.0) { frag = vec4(0.0); return; } q = sqrt(q); t0 = max(t0, (-b - q) / a); t1 = min(t1, (-b + q) / a);
  float thin = clamp(abs(rd.y) * 2.6 + 0.10, 0.0, 1.0), pix = 2.0 * uTan.y / uRes.y, t = t0, j = grain(gl_FragCoord.xy); bool first = true;
  for (int i = 0; i < 96; i++) {
    if (t >= t1 || T < 0.01) break;
    float y = abs(ro.y + rd.y * t), dt = clamp(0.40 * (y + 0.0032) / max(abs(rd.y), 0.03), 0.0011 + 0.004 * t, 0.07); if (first) { t += dt * j; first = false; }
    vec3 p = ro + rd * (t + dt * 0.5); float r = length(p.xz), h = abs(p.y); vec2 uv = p.xz * 0.5 + 0.5; float lod = log2(max(1.0, t * pix * 1024.0 / max(0.45, sqrt(abs(rd.y)))) ) - 0.4;
    float puff = texture(tNoise, p * vec3(7.0, 16.0, 7.0)).r;
    vec3 e = textureLod(tGal, uv, lod).rgb; float hs = (0.0021 + 0.009 * exp(-r * r * 26.0)) * (0.6 + 0.8 * puff);
    float l = dot(e, vec3(0.33)); vec3 em = max(vec3(0.0), mix(vec3(l), e, 1.55)) * (0.42 + 1.5 * l) * mix(vec3(1.0), vec3(1.16, 0.92, 0.62), exp(-r * r * 13.0)) * exp(-h / hs) / hs * 0.62 * thin;
    float r2 = r * r + p.y * p.y * 2.6; em += vec3(1.0, 0.74, 0.46) * (exp(-r2 * 190.0) * 4.0 + exp(-r2 * 30.0) * 0.26 + exp(-r2 * 2200.0) * 60.0);          // the middle
    em += e * exp(-h * 18.0) * 0.16 * thin;                                                                       // a thin fog of stars above and below
    float hd = 0.0030 + 0.0022 * puff, du = textureLod(tDust, uv, lod - 1.0).r, ex = (du * 1.3 + 0.20 * smoothstep(0.02, 0.16, r) * smoothstep(1.0, 0.5, r)) * exp(-h / hd) / hd * 0.42;
    col += T * em * dt; T *= exp(-ex * dt); t += dt;
  }
  frag = vec4(col * uAmt, (1.0 - T) * uAmt);
}`;
async function makeGalaxyNow(book: Album, tNoise: THREE.Data3DTexture, px: { value: number }) {
  const [tGal, tDust, plan] = await Promise.all([picture(book, "galaxy.webp"), picture(book, "galaxy_dust.webp", false), new THREE.ImageLoader().loadAsync(`${BASE}tex/deep/galaxy_s.webp`)]), SIZE = 100;
  const veil = makeVeil({ scale: small ? 0.5 : 0.7, order: 15, fragment: GALAXY_F, uniforms: { tGal: { value: tGal }, tDust: { value: tDust }, tNoise: { value: tNoise }, uAmt: { value: 0 } } });
  const home = new THREE.Matrix4().makeScale(1 / SIZE, 1 / SIZE, 1 / SIZE);
  // single stars, placed by reading the photograph: more where it is brighter, in the colour it has there
  const S = 512, cv = document.createElement("canvas"); cv.width = cv.height = S; const cx = cv.getContext("2d", { willReadFrequently: true })!; cx.drawImage(plan, 0, 0, S, S);
  const d = cx.getImageData(0, 0, S, S).data, cum = new Float32Array(S * S); let sum = 0; for (let i = 0; i < S * S; i++) { sum += Math.max(0, (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 765 - 0.05) ** 1.5; cum[i] = sum; }
  const N = small ? 60000 : 150000, R = mulberry(11), pos = new Float32Array(N * 3), col = new Float32Array(N * 3), rnd = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    let x: number, y: number, z: number, cr: number[];
    if (i % 25 === 0) { const r = 0.9 * Math.pow(R(), 1.4), th = R() * 6.2832, u = R() * 2 - 1; x = r * Math.sqrt(1 - u * u) * Math.cos(th); z = r * Math.sqrt(1 - u * u) * Math.sin(th); y = r * u * 0.6; cr = [1, 0.84, 0.66]; }      // the halo: a few old stars all round
    else {
      const t = R() * sum; let lo = 0, hi = S * S - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < t) lo = m + 1; else hi = m; }
      x = (((lo % S) + R()) / S - 0.5) * 2; z = ((Math.floor(lo / S) + R()) / S - 0.5) * 2; const r = Math.hypot(x, z); y = (R() + R() + R() - 1.5) * (0.010 + 0.075 * Math.exp(-r * r * 60)); const mx = Math.max(d[lo * 4], d[lo * 4 + 1], d[lo * 4 + 2], 1); cr = [0, 1, 2].map((k) => 0.3 + 0.7 * (d[lo * 4 + k] / mx));
    }
    pos.set([x * SIZE, y * SIZE, z * SIZE], i * 3); const b = 0.5 + R() * 0.7; col.set(cr.map((v) => v * b), i * 3); rnd.set([R(), Math.pow(R(), 16)], i * 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aCol", new THREE.BufferAttribute(col, 3)); g.setAttribute("aRnd", new THREE.BufferAttribute(rnd, 2));
  const u = { uAmt: { value: 0 }, uPx: px };
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, ...GLOW, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 aCol; attribute vec2 aRnd; uniform float uAmt, uPx; varying vec3 vC; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; float s = (0.026 + aRnd.y * 0.40) * uPx * 420.0 / -mv.z; gl_PointSize = clamp(s, 1.15 * uPx, 6.0 * uPx); float far = min(1.0, s / (1.15 * uPx) + 0.07); vC = aCol * uAmt * far * (0.10 + 0.42 * aRnd.x * aRnd.x + 2.2 * aRnd.y) * smoothstep(3.0, 42.0, -mv.z); }`,
    fragmentShader: `varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * smoothstep(0.5, 0.05, r), 1.0); }` }));
  pts.frustumCulled = false; pts.renderOrder = 16; pts.visible = false;
  return { veil, home, points: pts, SIZE, set(amt: number) { veil.uniforms.uAmt.value = amt; veil.mesh.visible = amt > 0.001; u.uAmt.value = amt; pts.visible = amt > 0.001; } };
}

// ====================================================================== sparks torn off the disc

/** Burning grit carried round in the disc. The same few hundred are always near the camera: one that is left behind comes round again in front. Each is drawn as a line as long as the way it moves while the shutter is open. */
function makeSparks(order: number) {
  const N = small ? 420 : 900, R = mulberry(3), base = new Float32Array(N * 4), seed = new Float32Array(N * 2); for (let i = 0; i < N; i++) { base.set([R(), R(), R(), 0.25 + 1.1 * Math.pow(R(), 3)], i * 4); seed.set([R(), R()], i * 2); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute("aBase", new THREE.InstancedBufferAttribute(base, 4)); g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 2)); g.instanceCount = N;
  const u = { uAmt: { value: 0 }, uTime: { value: 0 }, uShut: { value: 0.05 }, uRes: { value: new THREE.Vector2(1280, 720) }, uPrev: { value: new THREE.Matrix4() }, uAt: { value: new V3() }, uGo: { value: new V3() } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, ...GLOW, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aBase; attribute vec2 aSeed; uniform float uTime, uShut, uAmt; uniform vec2 uRes; uniform vec3 uAt, uGo; uniform mat4 uPrev; varying vec2 vQ; varying vec3 vC;
      const vec3 BOX = vec3(9.0, 2.2, 9.0);
      vec3 go(){ return uGo * (0.55 + 0.9 * aSeed.y) + vec3(sin(aSeed.x * 50.0), 0.5 * sin(aSeed.y * 70.0), cos(aSeed.x * 50.0)) * 0.35; }
      void main(){ vec3 c = vec3(uAt.x, 0.18, uAt.z), p = c + (fract(aBase.xyz + (go() * uTime - c) / BOX) - 0.5) * BOX; p.y += 0.05 * sin(uTime * 3.0 + aSeed.x * 40.0);
        float edge = smoothstep(4.5, 3.0, length(p.xz - c.xz)) * smoothstep(1.1, 0.4, abs(p.y - c.y));
        vec4 a = projectionMatrix * modelViewMatrix * vec4(p, 1.0), b = uPrev * vec4(p - go() * uShut, 1.0); vQ = vec2(position.x, position.y);
        if (a.w < 0.12 || b.w < 0.12) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec2 pa = a.xy / a.w * uRes * 0.5, pb = b.xy / b.w * uRes * 0.5, d = pa - pb; float len = length(d); vec2 dir = len > 0.01 ? d / len : vec2(1.0, 0.0), nrm = vec2(-dir.y, dir.x);
        float w = clamp(uRes.y * 0.0125 * aBase.w / a.w, uRes.y * 0.0009, uRes.y * 0.0075), full = len + 2.0 * w; vec2 s = mix(pb - dir * w, pa + dir * w, position.x) + nrm * position.y * w;
        gl_Position = vec4(s / (uRes * 0.5) * a.w, a.z, a.w); float hot = aSeed.x; vC = mix(vec3(1.0, 0.30, 0.05), vec3(1.0, 0.72, 0.36), hot) * uAmt * edge * (3.0 + 11.0 * hot * hot) * clamp(4.0 * w / full + 0.08, 0.0, 1.0) * smoothstep(0.12, 0.7, a.w) * (0.6 + 0.4 * sin(uTime * (5.0 + 9.0 * aSeed.y) + aSeed.x * 60.0)); }`,
    fragmentShader: `varying vec2 vQ; varying vec3 vC; void main(){ float e = (1.0 - vQ.y * vQ.y) * smoothstep(0.0, 0.25, vQ.x) * smoothstep(1.0, 0.8, vQ.x); gl_FragColor = vec4(vC * e * e, 1.0); }` }));
  m.frustumCulled = false; m.renderOrder = order; m.visible = false; const now = new THREE.Matrix4(); let had = -1;
  return { mesh: m, set(amt: number) { u.uAmt.value = amt; m.visible = amt > 0.001; }, update(cam: THREE.PerspectiveCamera, t: number, w: number, h: number) {
    u.uRes.value.set(w, h); now.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const dt = t - had; if (had < 0 || dt <= 0 || dt > 0.2) u.uPrev.value.copy(now); u.uShut.value = dt > 0 && dt < 0.2 ? Math.min(dt, 0.045) : 0.03; u.uTime.value = t; had = t;
    // the gas here goes round the hole; so do they, a middling distance ahead of the camera
    const p = u.uAt.value.copy(cam.position), f = new V3(0, 0, -1).applyQuaternion(cam.quaternion); p.addScaledVector(f, 1.9); const r = Math.max(2.5, Math.hypot(p.x, p.z)); u.uGo.value.set(-p.z / r, 0, p.x / r).multiplyScalar(7.2 / Math.sqrt(r));
  }, after() { u.uPrev.value.copy(now); } };
}

export type Deep = Awaited<ReturnType<typeof buildDeep>>;
export async function buildDeep(o: { scene: THREE.Scene; tSky: THREE.Texture; skyTurn: THREE.Matrix4; px: { value: number } }) {
  const tNoise = await noiseBlock(), scene = o.scene, book = album("deep");
  const giant = makeStar(KINDS.giant, tNoise, 0.31, 24), blue = makeStar(KINDS.blue, tNoise, 0.77, 25), donor = makeStar(KINDS.donor, tNoise, 0.12, 26), feast = makeFeast(tNoise, 17, 27);
  const gBlue = makeGlare(0.9), gDwarf = makeGlare(0.4); gBlue.tint.setRGB(0.62, 0.80, 1.25); gDwarf.tint.setRGB(0.95, 0.97, 1.2); gBlue.mesh.renderOrder = 28; gDwarf.mesh.renderOrder = 28;
  scene.add(giant.mesh, blue.mesh, donor.mesh, feast.mesh, gBlue.mesh, gDwarf.mesh);
  const [neb, gal] = await Promise.all([makeNebula(book, tNoise, o.px), makeGalaxyNow(book, tNoise, o.px)]); book.close(); scene.add(neb.group, neb.gas.mesh, gal.veil.mesh, gal.points);
  const hole = makeHole(o.tSky, tNoise); (hole.uniforms.uSkyTurn.value as THREE.Matrix3).setFromMatrix4(o.skyTurn); scene.add(hole.mesh);
  const sparks = makeSparks(61); scene.add(sparks.mesh);
  // a flood of light over everything
  const uF = { uC: { value: new V3() } }, flood = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: uF, ...GLOW, blending: THREE.AdditiveBlending, vertexShader: `varying vec2 vN; void main(){ vN = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`, fragmentShader: `uniform vec3 uC; varying vec2 vN; void main(){ gl_FragColor = vec4(uC * exp(-dot(vN, vN) * 0.35), 1.0); }` })); flood.frustumCulled = false; flood.renderOrder = 70; flood.visible = false; scene.add(flood);
  // dust that closes in from the edges until there is nothing left to see, and opens again from the middle
  const uS = { tNoise: { value: tNoise }, uA: { value: 0 }, uAsp: { value: 1.78 }, uSeed: { value: 0 } }, dust = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: uS, ...OVER, vertexShader: `varying vec2 vN; void main(){ vN = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `precision highp sampler3D; uniform sampler3D tNoise; uniform float uA, uAsp, uSeed; varying vec2 vN; void main(){ vec2 p = vN * vec2(uAsp, 1.0); float r = length(p) / 1.9; vec3 q = vec3(p * 0.16, uSeed); float w = texture(tNoise, q * 0.8).r - 0.5; float n = texture(tNoise, q + w * 0.2).g * 0.6 + texture(tNoise, q * 2.6 + w * 0.4).g * 0.28 + texture(tNoise, q * 6.0).b * 0.12;
      float a = smoothstep(0.0, 0.62, uA * 2.35 - 1.62 + r + (n - 0.5) * 0.95 * (1.0 - uA * uA)); vec3 c = vec3(0.030, 0.012, 0.006) * n * (1.0 - a) * 4.0; gl_FragColor = vec4(c * a, a); }` })); dust.frustumCulled = false; dust.renderOrder = 69; dust.visible = false; scene.add(dust);
  const ID = new THREE.Matrix4(), size = new THREE.Vector2();
  return {
    giant, blue, donor, feast, gBlue, gDwarf, neb, gal, hole, sparks,
    flood(r: number, g: number, b: number) { uF.uC.value.set(r, g, b); flood.visible = r + g + b > 0.002; },
    dust(a: number, seed = 0.2) { uS.uA.value = a; uS.uSeed.value = seed; dust.visible = a > 0.001; },
    /** Draw the soft pictures for this frame, before the scene itself. */
    before(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, t: number) {
      gBlue.update(); gDwarf.update(); uS.uAsp.value = camera.aspect;
      neb.gas.mesh.visible = (neb.gas.uniforms.uAmt.value as number) > 0.001; if (neb.gas.mesh.visible) neb.gas.render(renderer, camera, ID, t);
      if (gal.veil.mesh.visible) gal.veil.render(renderer, camera, gal.home, t);
      hole.mesh.visible = (hole.uniforms.uAmt.value as number) > 0.001; if (hole.mesh.visible) hole.render(renderer, camera, ID, t);
      if (sparks.mesh.visible) { renderer.getDrawingBufferSize(size); sparks.update(camera, t, size.x, size.y); }
    },
    after() { sparks.after(); },
    /** The film is over and won't be shown again: give its pictures back to the graphics card. */
    dispose() {
      const all = [giant.mesh, blue.mesh, donor.mesh, feast.mesh, gBlue.mesh, gDwarf.mesh, neb.group, neb.gas.mesh, gal.veil.mesh, gal.points, hole.mesh, sparks.mesh, flood, dust]; const keep = new Set<unknown>([tNoise, o.tSky]);
      const drop = (u?: Record<string, { value: unknown }>) => { if (u) for (const k in u) { const t = u[k].value as THREE.Texture; if (t?.isTexture && !keep.has(t)) t.dispose(); } };
      for (const v of [neb.gas, gal.veil, hole]) { drop(v.uniforms); v.dispose(); }
      const g = new THREE.Group(); all.forEach((m) => { m.traverse((c) => drop(((c as THREE.Mesh).material as THREE.ShaderMaterial | undefined)?.uniforms)); g.add(m); }); scene.remove(...all); g.traverse((c) => { const m = c as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); });
    },
    /** Everything out. */
    clear() { giant.set(0, 0); blue.set(0, 0); donor.set(0, 0); feast.set(0, 0); gBlue.amt.value = gDwarf.amt.value = 0; neb.set(0, 0); neb.gas.uniforms.uAmt.value = 0; gal.set(0); hole.uniforms.uAmt.value = 0; sparks.set(0); this.flood(0, 0, 0); this.dust(0); },
  };
}
