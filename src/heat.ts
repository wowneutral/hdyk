// The air over the sun. The footage is flat, so this puts something round it: burning gas with real depth, lit from
// inside by the loops and from below by the surface, with darker clouds of it drifting across.

import * as THREE from "three";
import { small } from "./tidy";
import { makeVeil } from "./veil";

type Film = { tex: THREE.Texture; edge: { value: number }; zoom: { value: number }; amt: { value: number }; size: THREE.Vector2; light: THREE.Vector2; middle: number; radius: number; edgeAt: number };

export function makeHeat(scene: THREE.Scene, tNoise: THREE.Data3DTexture, film: Film) {
  const gasAmt = { value: 0 }, u = { tNoise: { value: tNoise }, uEdge: film.edge, uZoom: film.zoom, uSun: film.amt, uAmt: gasAmt, uAspect: { value: 1.78 }, uSize: { value: film.size }, uL: { value: film.light } };
  // measured in half heights of the screen, with the picture of the sun standing at z = 0 and the camera in front of it
  const gas = makeVeil({ scale: small ? 0.42 : 0.55, order: 38, uniforms: u, fragment: `
    uniform sampler3D tNoise; uniform float uEdge, uZoom, uAspect, uAmt, uSun; uniform vec2 uSize, uL;
    float grain(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    vec3 L, C; float R;
    float body(vec3 p, float up, bool fine){
      vec3 q = p * 0.33 + vec3(uTime * 0.0060, -uTime * 0.0150, uTime * 0.0045), w = texture(tNoise, q * 0.8 + 0.37).rgb - 0.5; float n = texture(tNoise, q + w * 0.22).g;
      if (fine) { vec3 f = p * 1.15 + vec3(-uTime * 0.010, -uTime * 0.040, 0.3); n = n * 0.64 + texture(tNoise, f + w * 0.6).g * 0.26 + texture(tNoise, f * 2.7 + w).a * 0.14; } else n *= 1.02;
      float low = exp(-up * 2.3), near = exp(-dot(p - L, p - L) * 1.6); return smoothstep(0.56, 0.84, n + 0.15 * low + 0.07 * near - 0.03) * (0.035 + 0.85 * low + 0.30 * near); }
    void main(){
      float h = max(uAspect * 1.06 * uSize.y / uSize.x, 0.98) * uZoom, w = h * uSize.x / uSize.y / uAspect, px = 2.0 * h / uSize.y;
      L = vec3((uL.x - 0.5) * 2.0 * w * uAspect, 1.0 - 2.0 * (uEdge + ((1.0 - uL.y) - ${film.edgeAt.toFixed(4)}) * h), 0.0); R = ${film.radius.toFixed(1)} * px; C = vec3((${film.middle.toFixed(1)} / uSize.x - 0.5) * 2.0 * w * uAspect, 1.0 - 2.0 * uEdge - R, 0.0);
      vec3 cam = vec3(0.0, 0.1, 3.4), d = normalize(vec3(vNdc.x * uAspect, vNdc.y, 0.0) - cam); const float N = ${small ? "20.0" : "32.0"}; float a0 = 2.3, a1 = 4.6, st = (a1 - a0) / N, s = a0 + st * grain(gl_FragCoord.xy), T = 1.0; vec3 sum = vec3(0.0);
      for (float i = 0.0; i < N; i++, s += st) { vec3 p = cam + d * s; float up = length(p - C) - R; if (up < 0.0) break; if (up > 2.4) continue;
        // nothing thick hangs right in front of the loops themselves
        float open = smoothstep(0.30, 0.90, length(p - L)) * mix(1.0, smoothstep(0.24, 0.74, length(p.xy - L.xy)), smoothstep(-0.30, 0.10, p.z)), k = body(p, up, true) * open; if (k < 0.004) continue;
        vec3 to = L - p; float r2 = dot(to, to), sh = exp(-(body(p + normalize(to) * 0.14, up, false) + body(p + normalize(to) * 0.34, up, false)) * 1.5), mu = dot(d, -to / sqrt(r2)), ph = 0.55 + 1.5 * pow(0.5 + 0.5 * mu, 3.0);
        vec3 c = mix(vec3(1.0, 0.20, 0.035), vec3(1.0, 0.52, 0.19), clamp(0.24 / (r2 + 0.12) - 0.30, 0.0, 1.0)) * sh * ph * 0.17 / (r2 + 0.10) + vec3(1.0, 0.17, 0.025) * exp(-up * 4.0) * 0.24;
        float a = 1.0 - exp(-k * st * 6.5); sum += T * a * c; T *= 1.0 - a; }
      float r = length(vec3(vNdc.x * uAspect, vNdc.y, 0.0) - L); sum += vec3(1.0, 0.34, 0.09) * (exp(-r * 2.4) * 0.04 + exp(-r * 6.0) * 0.03);      // and the glow in the lens itself
      frag = vec4(sum * uAmt * uSun, (1.0 - T) * 0.85 * uAmt * uSun); }` });
  scene.add(gas.mesh); const ID = new THREE.Matrix4();
  return { gas: gasAmt,
    update(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, t: number) { u.uAspect.value = camera.aspect; gas.mesh.visible = gasAmt.value * film.amt.value > 0.001; if (gas.mesh.visible) gas.render(renderer, camera, ID, t); },
    dispose() { scene.remove(gas.mesh); gas.dispose(); } };
}
