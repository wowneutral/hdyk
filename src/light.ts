// Light for the study and the lab. Each was lit once, properly, by ray tracing (Blender Cycles): how much light from
// the fire, the candles, the moon and the sky ends up on every point, after all its bounces, is stored on the point
// itself. What changes is worked out here, live: how bright each of those is right now, the sparkle on polished
// things, and the moon's light falling through the leaded window, pane by pane.

import * as THREE from "three";

export const NOISE = /* glsl */ `
float h13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h13(i), h13(i+vec3(1,0,0)), f.x), mix(h13(i+vec3(0,1,0)), h13(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h13(i+vec3(0,0,1)), h13(i+vec3(1,0,1)), f.x), mix(h13(i+vec3(0,1,1)), h13(i+vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm3(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a * vnoise(p); p *= 2.07; a *= 0.5; } return s; }
`;

/** The window: its opening in the wall, and the plane its glass sits in. */
export const WIN = { x0: 1.55, x1: 2.45, y0: 0.95, y1: 2.35, wall: -1.8, glass: -2.08 };
/** Where the moon's light comes from. */
export const TO_MOON = new THREE.Vector3(1.98, 4.2, -6.1).normalize();
export const FIRE_AT = new THREE.Vector3(-0.96, 0.4, -1.735);
/** The candelabra, the oil lamp, and the two candles on the mantelpiece, with how much of the candlelight is theirs. */
const CANDLES = [new THREE.Vector4(1.41, 1.14, -0.68, 0.62), new THREE.Vector4(-2.17, 0.865, -0.8, 0.24), new THREE.Vector4(-1.75, 1.53, -1.55, 0.07), new THREE.Vector4(-0.7, 1.53, -1.475, 0.07)];

/**
 * How much of the moon gets through to a point, given its line back to the glass. The two opening edges, the oak
 * bars and the strips of lead each cut into it, and because the moon has a width, everything is softer further away.
 */
export const WINDOW_GLSL = /* glsl */ `
uniform vec3 uToMoon;
float wEdge(float x, float a, float b, float s){ return clamp((x - a) / s + 0.5, 0.0, 1.0) * clamp((b - x) / s + 0.5, 0.0, 1.0); }
float wBar(float d, float w, float s){ return clamp((d + w * 0.5) / s + 0.5, 0.0, 1.0) - clamp((d - w * 0.5) / s + 0.5, 0.0, 1.0); }
float wLead(float f, float cell, float s){ float d = (fract(f) - 0.5); d = (0.5 - abs(d)) * cell; return wBar(d, 0.0085, s); }
float windowLight(vec3 p, float calm){
  float t = (${WIN.glass.toFixed(3)} - p.z) / uToMoon.z; if (t < 0.0) return 0.0;
  vec2 q = p.xy + uToMoon.xy * t; float s = 0.007 + 0.011 * t;
  float m = wEdge(q.x, 1.605, 2.395, s) * wEdge(q.y, 1.005, 2.295, s); if (m <= 0.0) return 0.0;
  if (p.z > ${WIN.wall.toFixed(3)}) { float t2 = (${WIN.wall.toFixed(3)} - p.z) / uToMoon.z; vec2 r = p.xy + uToMoon.xy * t2; m *= wEdge(r.x, ${WIN.x0}, ${WIN.x1}, 0.004 + 0.011 * t2) * wEdge(r.y, 0.955, ${WIN.y1}, 0.004 + 0.011 * t2); }
  m *= 1.0 - wBar(q.x - 2.0, 0.052, s); m *= 1.0 - wBar(q.y - 1.86, 0.052, s);
  float fx = q.x < 2.0 ? (q.x - 1.605) / 0.123 : (q.x - 2.026) / 0.123, fy = q.y < 1.86 ? (q.y - 1.005) / 0.1658 : (q.y - 1.886) / 0.1363;
  m *= (1.0 - wLead(fx, 0.123, s)) * (1.0 - wLead(fy, q.y < 1.86 ? 0.1658 : 0.1363, s));
  // the glass is old and uneven: it gathers the light in one place and thins it in another
  vec2 id = floor(vec2(fx + (q.x < 2.0 ? 0.0 : 7.0), fy + (q.y < 1.86 ? 0.0 : 9.0))); float pane = fract(sin(dot(id, vec2(12.7, 78.3))) * 43758.5);
  float ripple = sin(q.x * 61.0 + pane * 40.0 + 3.0 * sin(q.y * 23.0 + pane * 9.0)) * sin(q.y * 37.0 + pane * 20.0 + 2.0 * sin(q.x * 29.0));
  return m * (0.74 + 0.30 * pane + 0.24 * ripple * calm * smoothstep(0.2, 3.0, t));
}`;

export type Dissolve = { value: number };

/** The live settings every surface in a place shares. The study's are called by what they are there; the lab borrows the same four slots. */
export const makeLamps = () => ({
  uFireC: { value: new THREE.Color() }, uCandC: { value: new THREE.Color() }, uMoonC: { value: new THREE.Color() }, uSkyC: { value: new THREE.Color() }, uBeamC: { value: new THREE.Color() },
  uFireP: { value: FIRE_AT.clone() }, uCandP: { value: CANDLES }, uToMoon: { value: TO_MOON },
  uBare: { value: 0 }, uPlain: { value: 0 }, uEnvK: { value: 1 }, uTime: { value: 0 }, uGlow: { value: 1 },
  /** The walls, floor and ceiling that reflections are bent to fit, and the spot the reflection picture was taken from. */
  uBoxA: { value: new THREE.Vector3(-2.6, 0, -1.8) }, uBoxB: { value: new THREE.Vector3(3, 3.1, 3.2) }, uBoxC: { value: new THREE.Vector3(0.35, 1.3, 0.35) },
});
export type Lamps = ReturnType<typeof makeLamps>;
export const lamps = makeLamps();

const VERT_PARS = /* glsl */ `
attribute vec4 _fire, _cand, _moon, _sky;
#ifdef BARE
attribute vec4 _bare;
#endif
uniform vec3 uFireC, uCandC, uMoonC, uSkyC; uniform float uBare;
varying vec3 vWP, vInd; varying vec4 vDir;
vec3 undo(vec3 e){ e *= e; return e / (1.0 - min(e, vec3(0.9955))); }`;
const VERT = /* glsl */ `
#include <project_vertex>
vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;
{ vec3 F = undo(_fire.rgb), C = undo(_cand.rgb), N = undo(_moon.rgb) * uMoonC + undo(_sky.rgb) * uSkyC; float see = _moon.a;
  #ifdef BARE
  N = mix(N, undo(_bare.rgb) * uMoonC, uBare); see = mix(see, _bare.a, uBare);
  #endif
  vInd = F * (1.0 - _fire.a) * uFireC + C * (1.0 - _cand.a) * uCandC + N;
  vDir = vec4(F.g * _fire.a, C.g * _cand.a, see, _sky.a * 1.2549); }`;
const FRAG_PARS = /* glsl */ `
#include <common>
varying vec3 vWP, vInd; varying vec4 vDir;
uniform vec3 uFireC, uCandC, uBeamC, uFireP, uBoxA, uBoxB, uBoxC; uniform vec4 uCandP[4]; uniform float uPlain, uEnvK, uTime, uGlow, uDissolve;
${NOISE}${WINDOW_GLSL}
// a reflection of the room itself: find where the line of sight meets the walls, and look there
vec3 inRoom(vec3 r){ vec3 d = normalize(r), a = (uBoxB - vWP) / d, b = (uBoxA - vWP) / d, m = max(a, b); return vWP + d * max(0.05, min(min(m.x, m.y), m.z)) - uBoxC; }`;
const BURN = /* glsl */ `
#include <clipping_planes_fragment>
float disEdge = 0.0;
if (uDissolve > 0.0) { float disN = fbm3(vWP * 5.0) * 0.8 + fract(sin(dot(vWP.xz, vec2(12.9, 78.2))) * 43758.5) * 0.04 + vWP.y * 0.06, disT = uDissolve * 1.15 - 0.08; if (disN < disT) discard; disEdge = 1.0 - smoothstep(0.0, 0.05, disN - disT); }`;
const LIGHT = /* glsl */ `
#include <lights_fragment_maps>
{ IncidentLight B; B.visible = true; float rr = material.roughness; vec3 gn = nonPerturbedNormal;
  // the fire: a wide light, so its glint is soft
  vec3 v = (viewMatrix * vec4(uFireP, 1.0)).xyz - geometryPosition; float d = length(v); B.direction = v / d; material.roughness = min(1.0, rr + 0.13 / (0.6 + d));
  B.color = uFireC * (vDir.x * PI / max(dot(gn, B.direction), 0.17)); RE_Direct(B, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  // the candles: small and sharp
  vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) { vec3 q = uCandP[i].xyz - vWP; float k = dot(q, q) + 0.0008; c += q * uCandP[i].w / (k * sqrt(k)); }
  B.direction = normalize((viewMatrix * vec4(c, 0.0)).xyz); B.color = uCandC * (vDir.y * PI / max(dot(gn, B.direction), 0.17)); material.roughness = min(1.0, rr + 0.03);
  RE_Direct(B, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  // the moon, or in a dream the sun, through the window
  if (vDir.z > 0.004) { float w = windowLight(vWP, smoothstep(0.25, 0.6, dot(transformNormalByInverseViewMatrix(gn, viewMatrix), uToMoon))) * vDir.z; if (w > 0.002) { B.direction = normalize((viewMatrix * vec4(uToMoon, 0.0)).xyz); B.color = uBeamC * w; material.roughness = rr; RE_Direct(B, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); } }
  material.roughness = rr;
  // everything that arrives after a bounce. It comes from all over, but mostly from the lit side of the room, which is enough to show a surface's grain
  vec3 from = normalize((viewMatrix * vec4(normalize(uBoxC + vec3(-0.7, 0.05, -0.6) - vWP) + vec3(0.0, 0.35, 0.0), 0.0)).xyz); float grain = (0.55 + 0.45 * dot(geometryNormal, from)) / (0.55 + 0.45 * dot(gn, from) + 0.06);
  reflectedLight.indirectDiffuse += material.diffuseContribution * vInd * clamp(grain, 0.4, 1.6);
  // for the drawing: bare shapes, with no colour or grain, lit from one side
  if (uPlain > 0.0) { vec3 wn = transformNormalByInverseViewMatrix(gn, viewMatrix); reflectedLight.indirectDiffuse *= 1.0 - uPlain; reflectedLight.directDiffuse *= 1.0 - 0.9 * uPlain; reflectedLight.directSpecular *= 1.0 - uPlain; radiance *= 1.0 - uPlain; reflectedLight.indirectDiffuse += uPlain * (mix(vec3(0.10), vec3(0.34), wn.y * 0.5 + 0.5) + 0.42 * max(0.0, dot(wn, vec3(0.42, 0.25, 0.87))) + 0.20 * vDir.z * windowLight(vWP, 0.0)); }
  // reflections only show what the place is lit by: dim corners stay dim
  float near = dot(vInd + uFireC * vDir.x + uCandC * vDir.y, vec3(0.3333)); iblIrradiance = vec3(0.0); radiance *= uEnvK * clamp(pow(near * 7.0, 0.7), 0.03, 1.6);
  #ifdef USE_CLEARCOAT
  clearcoatRadiance *= uEnvK * clamp(pow(near * 7.0, 0.7), 0.03, 1.6);
  #endif
}`;
const EMBER: Record<string, string> = {
  // charred logs: the fire has eaten into them along the cracks, and the cracks breathe
  log: /* glsl */ `{ vec3 q = vWP * vec3(24.0, 46.0, 46.0); float cr = 1.0 - abs(2.0 * fbm3(q + 1.7 * vec3(fbm3(q * 0.6), fbm3(q * 0.6 + 4.0), 0.0)) - 1.0), low = smoothstep(0.40, 0.12, vWP.y), br = 0.62 + 0.38 * sin(uTime * 0.9 + fbm3(vWP * 6.0) * 9.0) * (0.6 + 0.4 * sin(uTime * 2.3 + vWP.x * 9.0));
    float eaten = smoothstep(0.36, 0.62, fbm3(vWP * 9.0 + 2.0)), k = smoothstep(0.93, 0.995, cr) * eaten * (0.12 + 0.88 * low) + smoothstep(0.50, 0.80, fbm3(q * 0.5 + 3.0)) * low * low * 0.8; k *= br; totalEmissiveRadiance += mix(vec3(1.0, 0.055, 0.004), vec3(1.0, 0.30, 0.045), k) * k * 3.4 * uGlow; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.155, 0.15), smoothstep(0.58, 0.75, fbm3(vWP * 21.0)) * 0.5); }`,
  // the bed underneath: coals, each at its own heat, under a dusting of ash
  ash: /* glsl */ `{ vec2 g = (vWP.xz + 0.006 * vec2(vnoise(vWP * 90.0), vnoise(vWP * 90.0 + 7.0))) * 78.0; vec2 i = floor(g), f = fract(g); float d1 = 9.0, d2 = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)); float a = h13(vec3(i + o, 1.0)), b = h13(vec3(i + o, 7.0)); vec2 r = o + vec2(a, b) - f; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; id = fract(a * 7.3 + b * 3.1); } else if (d < d2) d2 = d; }
    float gap = smoothstep(0.0, 0.28, sqrt(d2) - sqrt(d1)), mid = 1.0 - smoothstep(0.10, 0.42, length((vWP.xz - vec2(-0.95, -1.74)) * vec2(0.9, 1.7))), heat = smoothstep(0.45, 1.05, id * 0.50 + mid * 0.60 + 0.12 * sin(uTime * (0.5 + id) + id * 30.0)) * (0.55 + 0.6 * vnoise(vWP * 260.0)); diffuseColor.rgb *= 0.35 + 0.65 * gap;
    totalEmissiveRadiance += (mix(vec3(1.0, 0.045, 0.003), vec3(1.0, 0.30, 0.05), heat) * heat * heat * (0.30 + 0.70 * gap) * 3.6 + vec3(1.0, 0.10, 0.008) * (1.0 - gap) * mid * 1.1) * uGlow; }`,
};

/** Give a material a place's stored light. It can also burn away, as `burn.value` goes from 0 to 1, with a glowing edge. */
export function lit<T extends THREE.MeshStandardMaterial>(mat: T, lamps: Lamps, burn: Dissolve, o: { bare?: boolean; ember?: "log" | "ash" } = {}) {
  if (o.bare) mat.defines = { ...mat.defines, BARE: "" };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, lamps, { uDissolve: burn });
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>\n${VERT_PARS}`).replace("#include <project_vertex>", VERT);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", FRAG_PARS)
      .replace("#include <envmap_physical_pars_fragment>", THREE.ShaderChunk.envmap_physical_pars_fragment.replace("reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );", "reflectVec = inRoom(transformDirectionByInverseViewMatrix( reflectVec, viewMatrix ));"))
      .replace("#include <clipping_planes_fragment>", BURN)
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= vDir.w;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\ntotalEmissiveRadiance += disEdge * vec3(6.0, 1.7, 0.35);\n${o.ember ? EMBER[o.ember] : ""}`)
      // any ordinary lamps in the scene are for the few things that move; this surface already has its light
      .replace("#include <lights_fragment_begin>", THREE.ShaderChunk.lights_fragment_begin.replace(/NUM_(POINT|SPOT|DIR|RECT_AREA|HEMI)_LIGHTS/g, "0"))
      .replace("#include <lights_fragment_maps>", LIGHT);
  };
  mat.customProgramCacheKey = () => `study${o.bare ? "b" : ""}${o.ember ?? ""}`;
  return mat;
}
