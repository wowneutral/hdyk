// The air in a room, and the way a film camera sees. Air: smoke and dust that catch the light, worked out from how far
// away everything is, so a fire glows in front of what is behind it and a shadow can be seen crossing the room. Camera:
// what the picture does while the camera swings, and motes that drift close to the lens, far out of focus.

import * as THREE from "three";
import { Pass } from "postprocessing";
import { noiseBlock } from "./veil";
import { small } from "./tidy";

const VERT = /* glsl */ `out vec2 vNdc; void main(){ vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const tri = new THREE.BufferGeometry(); tri.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));

export type Glow = { at: THREE.Vector3; color: THREE.Color; /** how wide the light itself is, in metres */ wide: number };
type U = Record<string, { value: unknown }>;

/** Lights, and optionally a piece of shader that marches through the air a step at a time (it adds to `air`, given o, d, len and j). */
export class AirPass extends Pass {
  private half = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  private mat: THREE.ShaderMaterial; private mix: THREE.ShaderMaterial; private quad: THREE.Mesh; private sc = new THREE.Scene(); private oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  u: U; lights: Glow[] = []; cam: THREE.PerspectiveCamera; t = 0; private ready = false; private scale: number;
  constructor(cam: THREE.PerspectiveCamera, o: { march?: string; uniforms?: U; lights?: number; scale?: number } = {}) {
    super("AirPass"); this.cam = cam; this.needsSwap = true; this.needsDepthTexture = true; this.scale = (o.scale ?? 0.5) * (small ? 0.8 : 1); const n = o.lights ?? 6;
    this.u = { ...o.uniforms, tDepth: { value: null }, tCol: { value: null }, tNoise: { value: null }, uInv: { value: new THREE.Matrix4() }, uCamW: { value: new THREE.Matrix4() }, uCamP: { value: new THREE.Vector3() }, uTime: { value: 0 }, uJ: { value: 0 }, uSmoke: { value: 0.6 }, uThick: { value: 0.0 }, uDens: { value: 1 }, uLP: { value: Array.from({ length: n }, () => new THREE.Vector4()) }, uLC: { value: Array.from({ length: n }, () => new THREE.Color(0, 0, 0)) }, uRay: { value: 0 }, uRayAt: { value: new THREE.Vector2(0.5, 0.5) }, uRayC: { value: new THREE.Color(1, 1, 1) }, uRayMin: { value: 1.1 }, uAsp: { value: 1.78 } };
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: this.u as THREE.ShaderMaterialParameters["uniforms"], vertexShader: VERT, depthTest: false, depthWrite: false, fragmentShader: /* glsl */ `precision highp sampler3D;
      in vec2 vNdc; out vec4 frag; uniform sampler2D tDepth, tCol; uniform sampler3D tNoise; uniform mat4 uInv, uCamW; uniform vec3 uCamP, uRayC; uniform float uTime, uJ, uSmoke, uThick, uDens, uRay, uRayMin, uAsp; uniform vec2 uRayAt; uniform vec4 uLP[${n}]; uniform vec3 uLC[${n}];
      float smoke(vec3 p){ return texture(tNoise, p * 0.17 + vec3(uTime * 0.004, -uTime * 0.011, 0.0)).g * 0.62 + texture(tNoise, p * 0.46 + vec3(0.0, -uTime * 0.021, uTime * 0.009)).r * 0.38; }
      float jitter(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      // SPLICE
      void main(){ vec2 uv = vNdc * 0.5 + 0.5; float z = texture(tDepth, uv).r; vec4 v = uInv * vec4(vNdc, z * 2.0 - 1.0, 1.0); vec3 o = uCamP, d = (uCamW * vec4(v.xyz / v.w, 1.0)).xyz - o; float len = length(d), j = jitter(gl_FragCoord.xy + uJ); d /= len; len = min(len, 60.0); vec3 air = vec3(0.0);
        // the light one lamp throws back at you from all the air along the line of sight has an exact answer
        for (int i = 0; i < ${n}; i++) { if (uLC[i].r + uLC[i].g + uLC[i].b < 1e-4) continue; vec3 q = o - uLP[i].xyz; float b = dot(d, q), h = sqrt(max(dot(q, q) - b * b, uLP[i].w * uLP[i].w)); vec3 p = o + d * clamp(-b, 0.0, len); air += uLC[i] * (atan((len + b) / h) - atan(b / h)) / h * mix(1.0, 2.1 * smoke(p), uSmoke); }
        air *= uDens;
        // MARCH
        // beams: whatever is very bright smears outwards, away from the light's own place on the screen
        if (uRay > 0.001) { vec2 st = (uRayAt - uv) / 26.0, q = uv + st * j; vec3 s = vec3(0.0); float k = 1.0, sum = 0.0; for (int i = 0; i < 26; i++) { vec3 c = texture(tCol, clamp(q, 0.001, 0.999)).rgb; float l = max(c.r, max(c.g, c.b)); s += min(c * smoothstep(uRayMin, uRayMin * 2.6, l), 5.0) * k; sum += k; k *= 0.955; q += st; } air += s / sum * uRayC * uRay; }
        frag = vec4(min(air, 40.0), exp(-len * uThick)); }`.replace("// SPLICE", o.march ? o.march.split("//MARCH")[0] : "").replace("// MARCH", o.march ? o.march.split("//MARCH")[1] ?? "" : "") });
    this.mix = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { tCol: this.u.tCol as { value: null }, tAir: { value: this.half.texture } }, vertexShader: VERT, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */ `in vec2 vNdc; out vec4 frag; uniform sampler2D tCol, tAir; void main(){ vec2 uv = vNdc * 0.5 + 0.5, px = 1.0 / vec2(textureSize(tAir, 0)); vec4 a = vec4(0.0); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) a += texture(tAir, uv + vec2(float(i), float(j)) * px); a /= 9.0; vec4 c = texture(tCol, uv); frag = vec4(c.rgb * a.a + a.rgb, c.a); }` });
    this.quad = new THREE.Mesh(tri, this.mat); this.quad.frustumCulled = false; this.sc.add(this.quad);
    void noiseBlock().then((t) => { this.u.tNoise.value = t; this.ready = true; });
  }
  setDepthTexture(t: THREE.Texture) { this.u.tDepth.value = t; }
  setSize(w: number, h: number) { this.half.setSize(Math.max(2, Math.round(w * this.scale)), Math.max(2, Math.round(h * this.scale))); this.u.uAsp.value = w / h; }
  render(renderer: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, output: THREE.WebGLRenderTarget) {
    const u = this.u, c = this.cam; (u.uInv.value as THREE.Matrix4).copy(c.projectionMatrixInverse); (u.uCamW.value as THREE.Matrix4).copy(c.matrixWorld); (u.uCamP.value as THREE.Vector3).setFromMatrixPosition(c.matrixWorld); u.uTime.value = this.t; u.uJ.value = 5.588238 * Math.floor((this.t * 60) % 64); u.tCol.value = input.texture;
    const P = u.uLP.value as THREE.Vector4[], C = u.uLC.value as THREE.Color[]; P.forEach((p, i) => { const l = this.lights[i]; if (l && this.ready) { p.set(l.at.x, l.at.y, l.at.z, l.wide); C[i].copy(l.color); } else C[i].setRGB(0, 0, 0); });
    const auto = renderer.autoClear; renderer.autoClear = false; this.quad.material = this.mat; renderer.setRenderTarget(this.half); renderer.render(this.sc, this.oc); this.quad.material = this.mix; renderer.setRenderTarget(this.renderToScreen ? null : output); renderer.render(this.sc, this.oc); renderer.autoClear = auto;
  }
  dispose() { this.half.dispose(); this.mat.dispose(); this.mix.dispose(); }
}

/** The shutter: while the camera moves, everything smears along the way it moved. It works out from the depth where each point was one frame ago. */
export class ShutterPass extends Pass {
  private mat: THREE.ShaderMaterial; private sc = new THREE.Scene(); private oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); cam: THREE.PerspectiveCamera; private prev = new THREE.Matrix4(); private now = new THREE.Matrix4(); private had = false; private last = new THREE.Vector3(); private lastQ = new THREE.Quaternion(); amount = 0.55;
  constructor(cam: THREE.PerspectiveCamera) {
    super("ShutterPass"); this.cam = cam; this.needsSwap = true; this.needsDepthTexture = true;
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { tDepth: { value: null }, tCol: { value: null }, uInv: { value: new THREE.Matrix4() }, uWas: { value: new THREE.Matrix4() }, uK: { value: 0 } }, vertexShader: VERT, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */ `in vec2 vNdc; out vec4 frag; uniform sampler2D tDepth, tCol; uniform mat4 uInv, uWas; uniform float uK;
        void main(){ vec2 uv = vNdc * 0.5 + 0.5; float z = texture(tDepth, uv).r; vec4 w = uInv * vec4(vNdc, z * 2.0 - 1.0, 1.0); w /= w.w; vec4 q = uWas * w; vec2 v = (vNdc - q.xy / q.w) * 0.5 * uK; float l = length(v); if (l > 0.045) v *= 0.045 / l; if (l < 0.0006) { frag = texture(tCol, uv); return; }
          float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5; vec3 c = vec3(0.0); for (int i = 0; i < 9; i++) c += texture(tCol, clamp(uv + v * ((float(i) + j) / 8.0 - 0.5), 0.001, 0.999)).rgb; frag = vec4(c / 9.0, 1.0); }` });
    const m = new THREE.Mesh(tri, this.mat); m.frustumCulled = false; this.sc.add(m);
  }
  setDepthTexture(t: THREE.Texture) { this.mat.uniforms.tDepth.value = t; }
  /** Call before the frame is drawn: is the camera moving fast enough to matter? A sudden jump is a cut, not a move. */
  look(dt: number) {
    const c = this.cam; c.updateMatrixWorld(); this.now.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); const moved = this.last.distanceTo(c.position), turned = this.lastQ.angleTo(c.quaternion), v = (moved * 0.4 + turned) / Math.max(dt, 0.004);
    this.enabled = this.had && v > 0.05 && moved < 1.2 && turned < 0.25; const u = this.mat.uniforms; u.uInv.value.copy(this.now).invert(); u.uWas.value.copy(this.prev); u.uK.value = this.amount * Math.min(1.6, 0.0167 / Math.max(dt, 0.004) * 1.6 + 0.2) * Math.min(1, (v - 0.05) * 6);
    this.prev.copy(this.now); this.last.copy(c.position); this.lastQ.copy(c.quaternion); this.had = true;
  }
  render(renderer: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, output: THREE.WebGLRenderTarget) { this.mat.uniforms.tCol.value = input.texture; renderer.setRenderTarget(this.renderToScreen ? null : output); renderer.render(this.sc, this.oc); }
  dispose() { this.mat.dispose(); }
}

/** Motes close to the lens. They live in a box that travels with the camera, and are so near that each is a soft disc of light. */
export function makeMotes(count = 70, box = 2.4) {
  const N = small ? Math.round(count * 0.6) : count, s = new Float32Array(N * 4); let k = 0.37; const R = () => (k = (k * 16807.13 + 0.417) % 1); for (let i = 0; i < N * 4; i++) s[i] = R();
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute("aS", new THREE.BufferAttribute(s, 4));
  const u = { uAmt: { value: 1 }, uTime: { value: 0 }, uPx: { value: 1 }, uAt: { value: new THREE.Vector3() }, uC: { value: new THREE.Color(1, 0.6, 0.3) }, uRise: { value: 0.03 } };
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aS; uniform float uTime, uPx, uAmt, uRise; uniform vec3 uAt, uC; varying vec3 vC; varying float vR; void main(){ vec3 B = vec3(${box.toFixed(2)}), p = aS.xyz * B + vec3(0.06 * sin(uTime * 0.21 + aS.w * 40.0), uTime * uRise * (0.4 + aS.w), 0.06 * cos(uTime * 0.17 + aS.x * 50.0)); p = uAt + (fract((p - uAt) / B) - 0.5) * B;
        vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; float z = -mv.z, blur = abs(1.0 / max(z, 0.05) - 1.0 / 1.9) * 0.0062, r = max(0.0011 / max(z, 0.05) + blur * 1.6, 0.0008); gl_PointSize = clamp(r * uPx, 1.0, 90.0); vR = gl_PointSize;
        float a = smoothstep(0.10, 0.30, z) * smoothstep(${(box * 0.5).toFixed(2)}, ${(box * 0.38).toFixed(2)}, length(p - uAt)); vC = uC * uAmt * a * (0.35 + 0.65 * aS.w) * (0.7 + 0.3 * sin(uTime * (0.4 + aS.y) + aS.x * 30.0)) * min(1.0, 26.0 / (vR * vR) + 0.012); }`,
    fragmentShader: `varying vec3 vC; varying float vR; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0, soft = clamp(3.0 / vR, 0.06, 1.0), d = smoothstep(1.0, 1.0 - soft, r) * mix(1.0, 0.72 + 0.45 * r * r, clamp(vR / 14.0 - 0.3, 0.0, 1.0)); gl_FragColor = vec4(vC * d, 1.0); }` }));
  m.frustumCulled = false; m.renderOrder = 9;
  return { mesh: m, u, update(cam: THREE.PerspectiveCamera, t: number, h: number) { u.uTime.value = t; u.uAt.value.copy(cam.position); u.uPx.value = h / (2 * Math.tan((cam.fov * Math.PI) / 360)); } };
}
