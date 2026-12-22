// The black hole at the middle of the galaxy. Every pixel follows a ray of light backwards, step by step, while
// gravity bends it: some rays end in the hole, some come out behind it, and some go round it more than once, which
// is where the thin bright ring comes from. The bending is the real equation for light near a hole that doesn't
// spin. Everything here is measured in the hole's own radius, with the disc of hot gas lying flat at y = 0.

import * as THREE from "three";
import { LOOK_DIR, makeVeil } from "./veil";

export const HOLE = { inner: 2.9, outer: 17 };

const FRAGMENT = /* glsl */ `
uniform sampler2D tSky; uniform sampler3D tNoise; uniform mat3 uSkyTurn;
uniform float uAmt, uSky, uGlow, uSpin, uExpo;
${LOOK_DIR}
const float RI = ${HOLE.inner.toFixed(2)}, RO = ${HOLE.outer.toFixed(1)}, TAU = 6.2831853;

vec3 sky(vec3 d){ d = uSkyTurn * d; float u = atan(d.z, -d.x) / TAU, v = asin(clamp(d.y, -1.0, 1.0)) / 3.1415927 + 0.5; return textureLod(tSky, vec2(1.0 - fract(u), v), 0.0).rgb; }

float height(float r){ return 0.018 + 0.021 * r + 0.0009 * r * r; }

// threads of gas, drawn out along their orbits. ph is the angle in turns; four sizes of thread, all repeating once round
float threads(float r, float ph, float y, float px){
  float l = log2(max(px * 64.0, 1e-4)), k = textureLod(tNoise, vec3(r * 0.09, ph * 3.0, 0.4), 0.0).r; r += (k - 0.5) * 0.9;      // eddies: no orbit is a perfect circle
  float a = textureLod(tNoise, vec3(r * 0.27, ph * 2.0, y * 0.5 + 0.13), l - 1.9).r;
  float b = textureLod(tNoise, vec3(r * 0.83 + 0.37, ph * 3.0 + 0.3, y * 0.9 + 0.51), l - 0.27).b;
  float c = textureLod(tNoise, vec3(r * 2.3 + 0.11, ph * 5.0 + 0.7, y * 1.3 + 0.77), l + 1.2).a;
  float n = a * 0.44 + b * 0.34 + c * 0.30;
  if (px < 0.012) n += (textureLod(tNoise, vec3(r * 6.1 + 0.5, ph * 9.0 + 0.2, y * 2.0), l + 2.6).a - 0.5) * 0.22 * smoothstep(0.012, 0.003, px);
  return n;
}

// what the gas at p gives off, and how much it blocks, for each unit of length
vec4 gas(vec3 p, vec3 v, float r, float px){
  float h = height(r), y = p.y / h; if (y * y > 5.6) return vec4(0.0);
  float ph = atan(p.z, p.x) / TAU, om = uSpin * pow(r, -1.5);
  // gas near the hole goes round faster, which would wind the threads up for ever; so two copies take turns to start afresh
  const float P = 30.0; float t1 = mod(uTime, P), t2 = mod(uTime + P * 0.5, P), w = abs(2.0 * t1 / P - 1.0);
  float n = w < 0.985 ? threads(r, ph - om * t1, y * h, px) : 0.0; if (w > 0.015) n = mix(n, threads(r + 3.7, ph - om * t2 + 0.5, y * h, px), w);
  n = smoothstep(0.36, 0.76, n); n *= 0.45 + 0.55 * n;
  y /= 0.62 + 0.75 * n; float fall = exp(-y * y);                                       // thick where it is bright, thin where it is not
  float edge = smoothstep(RI - 0.08, RI + 0.30, r), rim = smoothstep(RO, RO * 0.42, r + (0.5 - n) * 9.0);
  float dens = fall * edge * rim * (0.035 + 1.6 * n * n);
  // the gas coming towards you is brighter and whiter than the gas going away
  float beta = sqrt(0.5 / max(r - 1.0, 0.6)); vec3 dir = vec3(-p.z, 0.0, p.x) / max(r, 1e-3) * sign(uSpin);
  float shift = sqrt(1.0 - beta * beta) / (1.0 + beta * dot(dir, v)) * sqrt(max(0.05, 1.0 - 1.0 / r));
  float heat = pow(RI / r, 0.86) * mix(1.0, shift, 0.72) * (0.56 + 0.74 * n);
  vec3 c = mix(vec3(0.42, 0.075, 0.010), vec3(1.0, 0.31, 0.045), smoothstep(0.10, 0.38, heat)); c = mix(c, vec3(1.0, 0.55, 0.150), smoothstep(0.34, 0.80, heat)); c = mix(c, vec3(1.0, 0.84, 0.56), smoothstep(0.86, 1.42, heat));
  float light = 7.5 * uExpo * pow(heat, 2.5) * (0.045 + 1.3 * n);
  float block = dens * 0.85 / h;
  return vec4(c * light * block, block);
}

void main(){
  vec3 v = lookDir(), p = uCam; vec3 L = cross(p, v); float h2 = dot(L, L), T = 1.0, went = 0.0, j = grain(gl_FragCoord.xy + 5.588 * floor(mod(uTime * 60.0, 64.0)));
  vec3 col = vec3(0.0); bool fell = false; float pix = 2.0 * uTan.y / uRes.y, seen = 0.0, T0 = 1.0;
  for (int i = 0; i < 230; i++) {
    float r2 = dot(p, p), r = sqrt(r2);
    if (r < 1.03) { fell = true; break; }
    if (r > 60.0 && dot(p, v) > 0.0) break;
    float dt = 0.105 * max(r - 0.72, 0.3), R = length(p.xz), h = height(R), ay = abs(p.y), vy = max(abs(v.y), 0.05);
    // slow down on the way into the gas, and go through it in small steps
    if (R > RI - 1.2 && R < RO + 2.0) dt = min(dt, max(0.42 * (ay - 1.9 * h) / vy, h * mix(0.42, 0.17, seen) / max(vy, 0.42)));
    if (i == 0) dt *= 0.35 + 0.65 * j;
    vec3 a = -1.5 * h2 * p / (r2 * r2 * r), vm = v + a * dt * 0.5, q = p + vm * dt, m = mix(p, q, 0.15 + 0.7 * j); float rm = length(m.xz);
    if (rm > RI - 0.1 && rm < RO && abs(m.y) < 2.4 * height(rm)) {
      vec4 g = smoothstep(0.05, 1.1, went) * gas(m, vm, rm, pix * (went + dt * 0.5) + 0.0015); seen = clamp(g.a * h * 0.7, 0.0, 1.0); float s = 1.0 - exp(-g.a * dt); if (g.a > 1e-5) { col += T * g.rgb / g.a * s; T *= 1.0 - s; }
    }
    // a thin glow hangs above and below the disc
    { vec3 e = mix(p, q, 0.5); float re = length(e.xz), k = exp(-abs(e.y) * 2.6 / (0.25 + 0.09 * re)) * smoothstep(RI, RI + 3.5, re) * smoothstep(RO + 3.0, 5.0, re); col += T * vec3(1.0, 0.50, 0.20) * k * uGlow * dt / (1.0 + 0.10 * re * re); }
    if (went < length(uCam)) T0 = T;                                                     // how much gas lies on this side of the hole
    float q2 = dot(q, q), qr = sqrt(q2); v = vm - 1.5 * h2 * q / (q2 * q2 * qr) * dt * 0.5; p = q; went += dt;
    if (T < 0.012) break;
  }
  if (!fell && T > 0.012) col += T * sky(normalize(v)) * uSky;
  // light that has gone all the way round at least once piles up in a ring too thin for the steps above to draw evenly,
  // so its line is worked out exactly: the angle at which a ray only just gets away
  { float r0 = length(uCam); if (r0 > 1.6) { vec3 d0 = lookDir(), c0 = -uCam / r0; float lim = asin(min(1.0, sqrt(6.75 / (1.0 + 6.75 / (r0 * r0 * r0))) / r0)), al = acos(clamp(dot(d0, c0), -1.0, 1.0)), wd = max(pix * 1.1, lim * 0.0042), x = (al - lim * 1.004) / wd;
      vec3 side = normalize(cross(c0, vec3(0.0, 1.0, 0.0))); float lean = 0.62 + 0.38 * dot(normalize(d0 - c0 * dot(d0, c0) + 1e-5), -side) * sign(uSpin); col += T0 * vec3(1.0, 0.74, 0.42) * exp(-x * x) * 1.5 * lean * mix(1.0, uExpo, 0.6); } }
  frag = vec4(col * uAmt, 1.0 - T);                                                    // the last number says how much of this pixel is gas
}`;

export function makeHole(tSky: THREE.Texture, tNoise: THREE.Data3DTexture) {
  const veil = makeVeil({ scale: 0.62, order: 60, smooth: true, fragment: FRAGMENT, uniforms: { tSky: { value: tSky }, tNoise: { value: tNoise }, uSkyTurn: { value: new THREE.Matrix3() }, uAmt: { value: 0 }, uSky: { value: 1.5 }, uGlow: { value: 0.03 }, uSpin: { value: 1.6 }, uExpo: { value: 1 } } });
  return veil;
}
