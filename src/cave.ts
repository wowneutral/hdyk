// Plato's cave. The rock was carved by code out of noise and cracked into planes, then lit once, properly, by ray
// tracing (Blender Cycles): the firelight and the daylight that reach every point, bounces and all, are stored on the
// rock itself. Real rock photographs (Poly Haven, CC0) give it its surface. What has to move is worked out live: the
// flicker, the shadow on the wall, and the fire's glow in the dusty air.
//
// The thing that throws the shadows is one solid shape. Seen from three sides it has three different outlines, a bird,
// a person and a tree. It is what is left when you keep only the points that lie inside all three outlines at once.

import * as THREE from "three";
import { album } from "./pictures";
import { loadPack } from "./pack";
import { free } from "./tidy";
import { makeFlame } from "./flame";
import { AirPass, makeMotes } from "./air";

const RAD = Math.PI / 180;
export const FIRE = new THREE.Vector3(-2.6, 2.48, 9.6), HANG = new THREE.Vector3(-1.61, 2.37, 4.98), SEAT = new THREE.Vector3(0, 1.3, 2.45);
const SIZE = 1.18, FLOOR = 1.43;                                 // how tall the thing is; the ledge the fire burns on
// the way out, from the fire to the mouth of the cave
const WAY = [[3.72, 3.3, 11.5], [4.9, 3.7, 13.1], [6.2, 4.5, 15.2], [7.1, 5.4, 17.4], [7.62, 6.5, 20.1], [7.45, 7.4, 22.6], [6.65, 8.3, 24.9], [5.5, 9.3, 27.0], [4.1, 10.2, 29.2], [2.9, 10.8, 30.7], [1.6, 11.5, 32.7], [0.6, 12.1, 34.9], [-0.1, 12.6, 37.0], [-0.5, 13.1, 39.4], [-0.65, 13.35, 42.4], [-0.7, 13.6, 46]].map((p) => new THREE.Vector3(...(p as [number, number, number])));
/** The turns (in degrees) at which the shadow reads as something, and what it reads as. */
export const SHAPES = [{ id: "bird", at: 0 }, { id: "tree", at: 60 }, { id: "person", at: 120 }] as const;
export type Shape = (typeof SHAPES)[number]["id"];

const COMMON = /* glsl */ `
  uniform vec3 uFireP, uFireC, uExit; uniform float uExp, uDay, uHaze, uTime, uPic;
  vec3 undo(vec3 e){ e *= e; return e / (1.0 - min(e, vec3(0.986))); }
  // light scattered towards you by dust, from one bright point, all along the line of sight (there is an exact answer)
  float dusty(vec3 o, vec3 d, float len, vec3 l){ vec3 q = o - l; float b = dot(d, q), h = sqrt(max(dot(q, q) - b * b, 0.02)); return (atan((len + b) / h) - atan(b / h)) / h; }
  vec3 through(vec3 c, vec3 p){ vec3 d = p - cameraPosition; float len = length(d); d /= len;
    c *= exp(-len * 0.006); c += uFireC * uHaze * 0.020 * dusty(cameraPosition, d, len, uFireP); c += vec3(0.75, 0.88, 1.0) * uDay * 0.05 * dusty(cameraPosition, d, len, uExit); return c; }`;

const ROCK_VERT = /* glsl */ `attribute vec4 _fire, _day; varying vec3 vP, vN; varying vec4 vF, vD;
  void main(){ vP = position; vN = normal; vF = _fire; vD = _day; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const ROCK_FRAG = /* glsl */ `
  uniform sampler2D tA, nA, tB, nB, tShade, tView; uniform mat4 uShadeM, uPicM; uniform float uShade, uSoft, uRelief; uniform vec4 uCrop, uPool; uniform float uGloom; uniform mat3 uLook; uniform vec2 uTan;
  varying vec3 vP, vN; varying vec4 vF, vD; ${COMMON}
  // the same photograph laid on from three sides and blended, so no part of the rock is stretched
  void tri(sampler2D d, sampler2D n, vec3 p, vec3 N, float s, out vec3 col, out vec3 nor){
    vec3 w = pow(abs(N), vec3(5.0)); w /= w.x + w.y + w.z; p /= s; vec3 a = dFdx(p), b = dFdy(p), c = vec3(0.0), t = vec3(0.0), m;
    if (w.x > 0.03) { c += w.x * textureGrad(d, p.zy, a.zy, b.zy).rgb; m = textureGrad(n, p.zy, a.zy, b.zy).xyz * 2.0 - 1.0; m = vec3(m.xy + N.zy, abs(m.z) * N.x); t += w.x * m.zyx; }
    if (w.y > 0.03) { c += w.y * textureGrad(d, p.xz, a.xz, b.xz).rgb; m = textureGrad(n, p.xz, a.xz, b.xz).xyz * 2.0 - 1.0; m = vec3(m.xy + N.xz, abs(m.z) * N.y); t += w.y * m.xzy; }
    if (w.z > 0.03) { c += w.z * textureGrad(d, p.xy, a.xy, b.xy).rgb; m = textureGrad(n, p.xy, a.xy, b.xy).xyz * 2.0 - 1.0; m = vec3(m.xy + N.xy, abs(m.z) * N.z); t += w.z * m; }
    col = c; nor = normalize(t); }
  float shade(vec3 p){ if (uShade < 0.01 || p.z > 3.9) return 0.0; vec4 q = uShadeM * vec4(p, 1.0); vec2 u = q.xy / q.w * 0.5 + 0.5; if (q.w < 0.0 || min(u.x, u.y) < 0.005 || max(u.x, u.y) > 0.995) return 0.0;
    // a flame has a width, so its shadows have soft edges: average a ring of samples
    float s = texture2D(tShade, u).r * 2.0, k = 2.0; for (int i = 0; i < 14; i++) { float a = float(i) * 2.39996, r = sqrt((float(i) + 0.5) / 14.0); s += texture2D(tShade, u + vec2(cos(a), sin(a)) * r * uSoft).r; k += 1.0; } return smoothstep(0.02, 0.98, s / k) * uShade; }
  vec3 view(vec2 ndc){ vec3 d = normalize(uLook * vec3(ndc * uTan, -1.0)); float lon = atan(d.x, d.z), lat = asin(clamp(d.y, -1.0, 1.0)); vec2 u = vec2(0.5 - (lon - uCrop.x) / uCrop.y, (lat - uCrop.z) / uCrop.w); vec3 e = pow(texture2D(tView, clamp(u, 0.001, 0.999)).rgb, vec3(1.6)); e /= 1.0 - min(e, vec3(0.985)); return pow(e, vec3(1.22)) * 1.15; }
  void main(){
    vec3 N = normalize(vN), c1, n1; float wall = smoothstep(-5.6, -6.5, vP.z) * step(0.35, abs(N.z));
    if (wall > 0.5) { vec3 c2, n2; tri(tB, nB, vP, N, 4.6, c1, n1); tri(tB, nB, vP.yxz * vec3(1.0, -1.0, 1.0) + 3.7, N.yxz, 2.9, c2, n2); n2 = n2.yxz; float m = smoothstep(0.38, 0.62, texture2D(tA, vP.xy * 0.052).g + 0.18 * sin(vP.x * 0.9 + vP.y * 1.3)); c1 = mix(c1, c2, m); n1 = normalize(mix(n1, n2, m)); } else tri(tA, nA, vP, N, 2.6, c1, n1);
    vec3 big = texture2D(tA, vP.xy * 0.067 + vP.zy * 0.041).rgb; c1 = pow(c1, vec3(2.2)) * mix(0.75, 1.45, smoothstep(0.12, 0.5, big.g)) * vD.a * 1.55; c1 = mix(c1, vec3(dot(c1, vec3(0.33))) * vec3(1.12, 1.0, 0.86), 0.25);
    vec3 V = normalize(cameraPosition - vP), L = normalize(uFireP - vP), E = undo(vF.rgb), H = normalize(L + V);
    float g = max(dot(N, L), 0.14), r = clamp(max(dot(n1, L), 0.0) / g, 0.0, 2.4), dark = shade(vP), crease = 0.62 + 0.38 * clamp(dot(n1, N) * 1.6 - 0.6, 0.0, 1.0);
    { float m = max(E.r, max(E.g, E.b)); E *= pow(clamp(m / 0.42, 0.02, 3.0), 0.42); } vec3 di = E * vF.a, ind = E * (1.0 - vF.a) * 0.86; { vec2 w = (vP.xy - uPool.xy) / uPool.zw; float pool = mix(1.0, 0.10 + 0.90 * exp(-dot(w, w)), smoothstep(-4.0, -5.8, vP.z)); di *= pool; ind *= mix(1.0, 0.55 + 0.45 * pool, 0.8); ind *= 1.0 - uGloom * (1.0 - smoothstep(-4.6, -6.3, vP.z)); }
    vec3 c = c1 * (di * r * (1.0 - dark) + ind * crease * (1.0 - 0.62 * dark)) * uFireC;
    c += di * uFireC * (1.0 - dark) * (0.05 * pow(max(dot(n1, H), 0.0), 46.0) + 0.012 * pow(max(dot(n1, H), 0.0), 9.0));            // a little damp
    vec3 K = normalize(uExit - vP); float gd = max(dot(N, K), 0.2), rd = mix(1.0, clamp(max(dot(n1, K), 0.0) / gd, 0.0, 2.0), 0.6); c += c1 * undo(vD.rgb) * uDay * rd * crease;
    if (uPic > 0.001) {                                            // the last trick: the outside world, thrown on the wall like everything else
      vec4 q = uPicM * vec4(vP, 1.0); vec2 u = q.xy / q.w; float ed = max(abs(u.x) / (uTan.x / uTan.y) * 1.0, abs(u.y)); float rag = texture2D(tA, vP.xy * 0.23).g * 0.10 + texture2D(tA, vP.xy * 0.9).r * 0.05;
      float in1 = q.w > 0.0 && vP.z < -5.0 ? smoothstep(1.16, 1.02, ed + rag * uRelief) : 0.0; float lit = mix(1.0, (0.35 + 0.95 * clamp(max(dot(n1, normalize(vec3(-0.45, 0.35, 1.0))), 0.0), 0.0, 1.0)) * dot(c1, vec3(0.33)) / 0.20, uRelief);
      c += view(u) * lit * in1 * uPic; vec3 to = vec3(0.35, 2.75, -6.8) - vP; float dd = dot(to, to); c += c1 * vec3(0.80, 0.90, 1.0) * uPic * uRelief * max(dot(n1, normalize(to)), 0.0) * max(0.15, normalize(to).z * -1.0) * 9.0 / (dd + 9.0) * (1.0 - in1); }
    gl_FragColor = vec4(through(c, vP) * uExp, 1.0); }`;

export type Cave = Awaited<ReturnType<typeof buildCave>>;

/** A smooth line through values set at certain times. */
function keys(rows: number[][]) {
  const n = rows[0].length - 1, T = rows.map((r) => r[0]);
  const slope = (i: number, k: number) => { const a = rows[Math.max(0, i - 1)], b = rows[Math.min(rows.length - 1, i + 1)]; const c = rows[i], l = (c[k] - a[k]) / Math.max(1e-4, c[0] - a[0]), r = (b[k] - c[k]) / Math.max(1e-4, b[0] - c[0]); return i === 0 || i === rows.length - 1 || l * r <= 0 ? 0 : (2 * l * r) / (l + r); };   // never overshoots
  return (t: number) => { let i = 0; while (i < rows.length - 2 && t > T[i + 1]) i++; const h = T[i + 1] - T[i], u = Math.min(1, Math.max(0, (t - T[i]) / h)), a = rows[i], b = rows[i + 1], out: number[] = [];
    for (let k = 1; k <= n; k++) { const m0 = slope(i, k) * h, m1 = slope(i + 1, k) * h, u2 = u * u, u3 = u2 * u; out.push((2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b[k] + (u3 - u2) * m1); } return out; };
}

export async function buildCave(renderer: THREE.WebGLRenderer) {
  const book = album("cave"), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const tex = async (n: string, rep = true) => { const t = await book.loadAsync(n); t.colorSpace = THREE.NoColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; return t; };
  const [tA, nA, tB, nB, tView, bust, gltf] = await Promise.all([tex("rock_face_03_diff.webp"), tex("rock_face_03_nor.webp"), tex("rock_wall_03_diff.webp"), tex("rock_wall_03_nor.webp"), tex("vista.jpg", false), book.loadAsync("room/marble_bust_01_diff.webp"), loadPack("cave")]);
  book.close(); bust.flipY = false; bust.colorSpace = THREE.SRGBColorSpace;
  const get = (n: string) => { let m: THREE.Mesh | undefined; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && (o.name === n || o.parent?.name === n)) m = o as THREE.Mesh; }); const g = m!.geometry; const a = g.attributes.position; if (!(a.array instanceof Float32Array) || !m!.matrixWorld.equals(new THREE.Matrix4())) { const f = new Float32Array(a.count * 3), v = new THREE.Vector3(); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a as THREE.BufferAttribute, i).applyMatrix4(m!.matrixWorld); v.toArray(f, i * 3); } g.setAttribute("position", new THREE.BufferAttribute(f, 3)); } return g; };

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.08, 400);
  const shared = { uFireP: { value: FIRE.clone() }, uFireC: { value: new THREE.Color() }, uExit: { value: new THREE.Vector3(-0.7, 14.6, 45.5) }, uExp: { value: 1 }, uDay: { value: 1 }, uHaze: { value: 1 }, uTime: { value: 0 }, uPic: { value: 0 } };

  // ---------------------------------------------------------------- the thing, on its stick, and the shadow it throws
  const thing = new THREE.Group(), body = new THREE.Mesh(get("thing"), new THREE.ShaderMaterial({ uniforms: { ...shared, tB: { value: tB }, nB: { value: nB }, uAmb: { value: 0.05 } },
    vertexShader: `varying vec3 vP, vN, vO, vM; void main(){ vO = position; vM = normal; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D tB, nB; uniform float uAmb; varying vec3 vP, vN, vO, vM; ${COMMON}
      void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vP), L = uFireP - vP; float d2 = dot(L, L); L /= sqrt(d2); vec3 w = pow(abs(normalize(vM)), vec3(4.0)); w /= w.x + w.y + w.z; vec3 o = vO * 1.5;
        vec3 c = texture2D(tB, o.zy).rgb * w.x + texture2D(tB, o.xz).rgb * w.y + texture2D(tB, o.xy).rgb * w.z; c = pow(c, vec3(2.2)) * vec3(1.25, 0.92, 0.66);
        float g = texture2D(tB, o.xy * vec2(6.0, 0.7)).g; N = normalize(N + (g - 0.45) * 0.35 * vec3(0.3, 0.0, 0.3));
        float edge = pow(1.0 - max(dot(N, V), 0.0), 3.0); vec3 E = uFireC * (max(dot(N, L), 0.0) * 9.0 / d2 + max(dot(-V, L), 0.0) * edge * 14.0 / d2 + uAmb * (0.6 + 0.4 * N.z));
        gl_FragColor = vec4(through(c * E, vP) * uExp, 1.0); }` }));
  body.scale.setScalar(SIZE); body.position.y = -SIZE / 2; thing.add(body); thing.position.copy(HANG); scene.add(thing);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 1.25, 7), body.material); stick.position.set(HANG.x, HANG.y - SIZE / 2 - 0.6, HANG.z); scene.add(stick);
  const shadeRT = new THREE.WebGLRenderTarget(768, 768, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: false }), lamp = new THREE.PerspectiveCamera(22, 1, 1, 9), black = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), shadeM = new THREE.Matrix4();
  const shadeScene = new THREE.Scene(), sBody = new THREE.Mesh(body.geometry, black), sStick = new THREE.Mesh(stick.geometry, black), sThing = new THREE.Group(); sBody.scale.copy(body.scale); sBody.position.copy(body.position); sThing.add(sBody); sThing.position.copy(HANG); sStick.position.copy(stick.position); shadeScene.add(sThing, sStick);

  // ---------------------------------------------------------------- the rock and the others who sit here
  const crop = new THREE.Vector4(-1.0 * RAD, 118.8 * RAD, -26.1 * RAD, 62.1 * RAD), look = new THREE.Matrix3(), tan = new THREE.Vector2(1, 0.5), picM = new THREE.Matrix4();
  const rock = new THREE.Mesh(get("rock"), new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: ROCK_VERT, fragmentShader: ROCK_FRAG, uniforms: { ...shared, tA: { value: tA }, nA: { value: nA }, tB: { value: tB }, nB: { value: nB }, tShade: { value: shadeRT.texture }, tView: { value: tView }, uShadeM: { value: shadeM }, uShade: { value: 1 }, uSoft: { value: 0.012 }, uPicM: { value: picM }, uRelief: { value: 0 }, uCrop: { value: crop }, uPool: { value: new THREE.Vector4(0.55, 2.4, 3.3, 2.6) }, uGloom: { value: 0 }, uLook: { value: look }, uTan: { value: tan } } }));
  rock.frustumCulled = false; scene.add(rock); const ru = (rock.material as THREE.ShaderMaterial).uniforms;
  const figures = new THREE.Mesh(get("figures"), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...shared, tD: { value: bust }, uGloom: ru.uGloom },
    vertexShader: `attribute vec4 _fire, _day; varying vec3 vP, vN; varying vec4 vF, vD; varying vec2 vU; void main(){ vP = position; vN = normal; vF = _fire; vD = _day; vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D tD; uniform float uGloom; varying vec3 vP, vN; varying vec4 vF, vD; varying vec2 vU; ${COMMON}
      void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vP); float iron = step(0.5, vD.a); vec3 c = mix(texture2D(tD, vU).rgb * vec3(0.62, 0.55, 0.48), vec3(0.10, 0.085, 0.075), iron);
        vec3 l = undo(vF.rgb) * uFireC * (1.0 - 1.15 * uGloom) + undo(vD.rgb) * uDay; vec3 to = vec3(0.35, 2.75, -6.8) - vP; l += vec3(0.80, 0.90, 1.0) * uPic * max(dot(N, normalize(to)), 0.0) * 9.0 / (dot(to, to) + 9.0) * 1.6;
        float sp = pow(max(dot(N, normalize(normalize(vec3(0.3, 2.4, -7.0) - vP) + V)), 0.0), mix(14.0, 40.0, iron)); gl_FragColor = vec4(through(c * l + l * sp * mix(0.05, 0.35, iron), vP) * uExp, 1.0); }` }));
  figures.frustumCulled = false; scene.add(figures);

  // ---------------------------------------------------------------- the world outside: a photograph big enough to stand in front of
  const outside = new THREE.Mesh(new THREE.SphereGeometry(180, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...shared, tView: { value: tView }, uCrop: { value: crop }, uWorld: { value: 1 } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D tView; uniform vec4 uCrop; uniform float uWorld, uExp; varying vec3 vD; void main(){ vec3 d = normalize(vD); vec2 u = vec2(0.5 - (atan(d.x, d.z) - uCrop.x) / uCrop.y, (asin(clamp(d.y, -1.0, 1.0)) - uCrop.z) / uCrop.w);
      vec3 e = pow(texture2D(tView, clamp(u, 0.001, 0.999)).rgb, vec3(1.6)); e /= 1.0 - min(e, vec3(0.985)); gl_FragColor = vec4(pow(e, vec3(1.22)) * 1.15 * uWorld * uExp, 1.0); }` }));
  outside.renderOrder = -2; outside.frustumCulled = false; scene.add(outside); const ou = (outside.material as THREE.ShaderMaterial).uniforms;

  // ---------------------------------------------------------------- fire, sparks, dust
  const flame = makeFlame(1.9, 2.9); flame.mesh.position.set(FIRE.x, FLOOR + 0.02, FIRE.z); scene.add(flame.mesh);
  const N = 420, sd = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) sd[i] = Math.random(); const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3)); sg.setAttribute("aS", new THREE.BufferAttribute(sd, 4));
  const sparks = new THREE.Points(sg, new THREE.ShaderMaterial({ uniforms: { ...shared, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 aS; uniform float uTime, uPx; varying float vA; void main(){ float k = fract(uTime * (0.16 + aS.w * 0.22) + aS.x); vec3 p = vec3(${FIRE.x}, ${FLOOR + 0.5}, ${FIRE.z}) + vec3((aS.y - 0.5) * 0.5, 0.0, (aS.z - 0.5) * 0.5);
        p.y += k * (1.6 + aS.w * 3.2); p.x += sin(uTime * 1.7 + aS.x * 40.0 + k * 7.0) * 0.28 * k + (aS.y - 0.5) * k * 1.2; p.z += cos(uTime * 1.3 + aS.y * 40.0 + k * 6.0) * 0.28 * k; vA = smoothstep(0.0, 0.06, k) * pow(1.0 - k, 1.6) * step(0.35, aS.z);
        vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = max(1.5, (0.012 + 0.022 * aS.w * aS.w) * uPx / -mv.z); }`,
    fragmentShader: `uniform vec3 uFireC; uniform float uExp; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.36, 0.07) * 13.0 * vA * smoothstep(0.5, 0.1, d) * uFireC.r * min(uExp, 2.0), 1.0); }` }));
  sparks.frustumCulled = false; scene.add(sparks);
  const M = 900, dg = new THREE.BufferGeometry(), dp = new Float32Array(M * 3); for (let i = 0; i < M; i++) { const up = i > 520; if (up) { const k = Math.random() * (WAY.length - 2), a = WAY[Math.floor(k)], b = WAY[Math.floor(k) + 1]; dp.set([a.x + (b.x - a.x) * (k % 1) + (Math.random() - 0.5) * 2.4, a.y + (b.y - a.y) * (k % 1) + (Math.random() - 0.4) * 2, a.z + (b.z - a.z) * (k % 1)], i * 3); } else dp.set([(Math.random() - 0.5) * 11, Math.random() * 4.6 + 0.2, Math.random() * 15 - 5.5], i * 3); }
  dg.setAttribute("position", new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dg, new THREE.ShaderMaterial({ uniforms: { ...shared, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime, uPx, uDay; uniform vec3 uFireP, uFireC, uExit; varying vec3 vC; void main(){ vec3 p = position + 0.22 * vec3(sin(uTime * 0.13 + position.y * 7.0), sin(uTime * 0.09 + position.x * 5.0), cos(uTime * 0.11 + position.x * 6.0)); vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(0.006 * uPx / -mv.z, 1.0, 5.0);
        float a = smoothstep(0.35, 1.2, -mv.z); vec3 f = uFireP - p, e = uExit - p; vC = a * (uFireC * 2.2 / (1.0 + dot(f, f)) * step(position.z, 12.5) + vec3(0.8, 0.9, 1.0) * uDay * 14.0 / (6.0 + dot(e, e))); }`,
    fragmentShader: `uniform float uExp; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * 0.5 * smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * uExp, 1.0); }` }));
  dust.frustumCulled = false; scene.add(dust);

  // ---------------------------------------------------------------- the air: smoke off the fire. The light has to cross it to reach the wall, and so do the shadows
  const air = new AirPass(camera, { lights: 1, scale: 0.42, uniforms: { ...shared, tShade: { value: shadeRT.texture }, uShadeM: { value: shadeM }, uShade: ru.uShade, uBeam: { value: 1 } },
    march: /* glsl */ `uniform sampler2D tShade; uniform mat4 uShadeM; uniform vec3 uFireP, uFireC, uExit; uniform float uShade, uBeam, uDay, uExp;
      float past(vec3 p){ if (uShade < 0.01) return 0.0; vec4 q = uShadeM * vec4(p, 1.0); if (q.w < 4.5) return 0.0; vec2 u = q.xy / q.w * 0.5 + 0.5; if (min(u.x, u.y) < 0.005 || max(u.x, u.y) > 0.995) return 0.0; return texture(tShade, u).r * smoothstep(4.5, 5.1, q.w) * min(1.0, uShade * 1.1); }
      //MARCH
      { float far = min(len, 15.0), dt = far / 30.0, t = dt * j; vec3 a = vec3(0.0); for (int i = 0; i < 30; i++) { vec3 p = o + d * t, L = uFireP - p; float r2 = dot(L, L), s = smoke(p * 1.5); s = smoothstep(0.30, 0.82, s); s = 0.16 + 1.5 * s * s; float g = dot(d, L) / max(sqrt(r2), 0.01), ph = 0.45 + 1.25 * pow(max(0.0, 0.5 + 0.5 * g), 4.0);      // smoke throws light on the way it was going
          a += uFireC * s * ph * (1.0 - 0.96 * past(p)) / (0.5 + r2 * 0.55); t += dt; } air += a * dt * 0.030 * uBeam; }` });
  const motes = makeMotes(90, 2.6); scene.add(motes.mesh);

  // ---------------------------------------------------------------- the camera: a seat you can't leave, then the way out
  const st = { turn: 28, spin: 0, shade: 1, fire: 1, offset: 1, mode: "seat" as "seat" | "film" | "picture", t: 0, exp: 1.55 };
  const pointer = new THREE.Vector2(), ps = new THREE.Vector2(); addEventListener("pointermove", (e) => pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)"), way = new THREE.CatmullRomCurve3([new THREE.Vector3(1.35, 2.75, 5.3), new THREE.Vector3(1.75, 3.0, 7.4), new THREE.Vector3(2.65, 3.3, 9.6), ...WAY.map((p) => p.clone().add(new THREE.Vector3(0, 0.3, 0)))], false, "centripetal");
  const OUT = 26.06, TURNED = 50.08;                                   // when the light breaks, and when it turns out to be a wall (seconds into the music)
  // time, x, y, z, turn (180 faces the wall, 0 faces the fire), tilt, lens, exposure
  const first = keys([[0, 0, 1.3, 2.45, 177.5, 6.2, 50, 1.55], [1.6, 0, 1.3, 2.45, 177.5, 6.2, 50, 1.55], [5.4, -0.55, 1.9, 2.15, 22, 9, 50, 0.26], [7.6, -1.0, 2.40, 1.25, -11.6, 1.2, 46, 0.082], [11.4, -1.02, 2.46, 1.75, -12.1, 0.2, 42, 0.066], [13.6, -0.1, 2.72, 3.6, -19, 0, 50, 0.066], [15.2, 1.35, 2.75, 5.3, -36, 0, 58, 0.095]]);
  const along = keys([[15.2, 0], [18, 0.16], [21.5, 0.5], [24.6, 0.86], [26.4, 0.965], [29.5, 1]]), eyes = keys([[15.2, 58, 0.095, -47, -2], [16.6, 60, 0.19, -46, -1], [18.6, 63, 1.1, -4, 6], [20.5, 64, 3.2, 4, 12], [23.6, 62, 3.4, 12, 9], [25.2, 58, 5.5, 2, 5], [26.0, 56, 16, 0, 3], [26.5, 55, 13, -1, 2], [29.4, 50, 0.95, -4, 1.5], [36, 46, 0.86, -3, 1.0], [44, 44, 0.84, 2.2, 0.4], [48.4, 44, 0.84, 3.2, 0.2], [70, 44, 0.84, 3.2, 0.2]]);
  const back = keys([[0, 0.35, 2.75, -1.18, 0, 0], [0.7, 0.35, 2.75, -1.18, 0, 0], [6.5, 0.2, 2.2, 1.4, 1.2, 0.8], [13, 0.05, 1.62, 3.35, 3.4, 1]]);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4();
  let w = 1, h = 1, flick = 1, picked = false; const jit = new THREE.Vector3();
  const aim = (pos: THREE.Vector3, yaw: number, tilt: number) => { camera.position.copy(pos); q.set(Math.sin(yaw * RAD) * Math.cos(tilt * RAD), Math.sin(tilt * RAD), Math.cos(yaw * RAD) * Math.cos(tilt * RAD)); camera.up.copy(up); camera.lookAt(b.copy(pos).add(q)); };
  const noise = (t: number) => Math.sin(t * 7.3) * 0.5 + Math.sin(t * 11.7 + 1.3) * 0.3 + Math.sin(t * 19.1 + 4.1) * 0.2 + Math.sin(t * 2.3 + 2.2) * 0.6;

  function update(dt: number, t: number) {
    shared.uTime.value = t; flick += (1 + noise(t) * 0.085 - flick) * Math.min(1, dt * 14); jit.set(noise(t * 0.83 + 9) * 0.035, noise(t * 0.71 + 3) * 0.03, noise(t * 0.9 + 21) * 0.035);
    shared.uFireP.value.copy(FIRE).add(jit); shared.uFireC.value.setRGB(1.0, 0.49 + 0.02 * flick, 0.18).multiplyScalar(1.55 * flick * st.fire); st.turn += st.spin * dt;
    thing.rotation.y = sThing.rotation.y = -st.turn * RAD; sThing.position.copy(HANG); ru.uShade.value = st.shade * 0.93; ru.uSoft.value = 0.0062 + 0.0022 * flick;
    // the shadow: photograph the thing from where the fire is, then throw that picture at the wall
    if (st.shade > 0.01 && st.mode !== "picture") { lamp.position.copy(shared.uFireP.value); lamp.up.copy(up); lamp.lookAt(HANG); lamp.updateMatrixWorld(); lamp.updateProjectionMatrix(); shadeM.multiplyMatrices(lamp.projectionMatrix, m4.copy(lamp.matrixWorld).invert()); const cc = renderer.getClearColor(new THREE.Color()).clone(), ca = renderer.getClearAlpha(); renderer.setClearColor(0, 1); renderer.setRenderTarget(shadeRT); renderer.clear(); renderer.render(shadeScene, lamp); renderer.setRenderTarget(null); renderer.setClearColor(cc, ca); }
    ps.lerp(reduce.matches ? jit.set(0, 0, 0) as unknown as THREE.Vector2 : pointer, 0.04);
    ru.uGloom.value = st.mode === "seat" ? 0.62 : st.mode === "film" ? 0.62 * (1 - THREE.MathUtils.smoothstep(st.t, 2, 6)) : 0;        // everyone here sits in the dark; only the wall is lit
    const tall = w / h < 0.8, still = reduce.matches ? 0 : 1; let fov = 50, exp = st.exp, off = st.offset;
    if (st.mode === "seat") { a.copy(SEAT).add(b.set(ps.x * 0.10 + Math.sin(t * 0.31) * 0.012 * still, ps.y * 0.05 + Math.sin(t * 0.43) * 0.01 * still, 0)); aim(a, 177.5, 6.2 + ps.y * 0.4); fov = tall ? 70 : 50; }
    else if (st.mode === "film") {
      const s = st.t; off = 0;
      if (s < 15.2) { const k = first(s); aim(a.set(k[0], k[1], k[2]), k[3], k[4]); fov = k[5]; exp = k[6]; }
      else { const k = eyes(s), u = along(s)[0]; way.getPointAt(Math.min(0.999, u), a); way.getTangentAt(Math.min(0.999, u), b); const yaw = Math.atan2(b.x, b.z) / RAD, tilt = Math.asin(b.y) / RAD, free = THREE.MathUtils.smoothstep(s, 24.8, 28); a.y += Math.sin(s * 5.2) * 0.022 * (1 - free) * still; aim(a, (yaw + k[2]) * (1 - free) + k[2] * free, (tilt * 0.72 + k[3]) * (1 - free) + k[3] * free); fov = k[0]; exp = k[1]; }
      shared.uDay.value = 1; ou.uWorld.value = 1; ru.uShade.value *= 1 - THREE.MathUtils.smoothstep(s, 0.4, 2.2) * 0; picked = false;
      if (tall) fov *= THREE.MathUtils.lerp(1.4, 1.22, THREE.MathUtils.smoothstep(s, 0.5, 5.4));
    } else {
      // the same picture, but on a wall: first exactly as you saw it, then from further and further back
      if (!picked) { picked = true; const f = 44 * (tall ? 1.22 : 1); tan.set(Math.tan((f * RAD) / 2) * (w / h), Math.tan((f * RAD) / 2)); q.set(Math.sin(3.2 * RAD) * Math.cos(0.2 * RAD), Math.sin(0.2 * RAD), Math.cos(3.2 * RAD) * Math.cos(0.2 * RAD)); m4.lookAt(a.set(0, 0, 0), q, up); look.setFromMatrix4(m4);
        const p0 = new THREE.PerspectiveCamera(f, w / h, 0.1, 50); p0.position.set(0.35, 2.75, -1.18); p0.lookAt(0.35, 2.75, -7); p0.updateMatrixWorld(); picM.multiplyMatrices(p0.projectionMatrix, m4.copy(p0.matrixWorld).invert()); }
      const s = st.t - TURNED, k = back(s); aim(a.set(k[0] + ps.x * 0.10 * k[4], k[1] + ps.y * 0.05 * k[4], k[2]), 180 - k[3] * 0.7, k[3]); fov = 44 * (tall ? 1.22 : 1) + 6 * k[4]; exp = 0.84; off = st.offset * THREE.MathUtils.smoothstep(s, 5, 13);
      ru.uRelief.value = THREE.MathUtils.smoothstep(s, 0.5, 5.5); shared.uDay.value = 0; ou.uWorld.value = 0;
    }
    const pic = st.mode === "picture"; shared.uPic.value = pic ? (0.92 + 0.10 * (flick - 1) * 6 * ru.uRelief.value) * (1 - 0.30 * ru.uRelief.value) : 0; if (pic) { shared.uFireC.value.multiplyScalar(0.05); exp *= 1 + 0.35 * ru.uRelief.value; ru.uShade.value = 0; }
    flame.mesh.visible = !pic && camera.position.z < 13; sparks.visible = flame.mesh.visible; outside.visible = !pic; flame.update(camera, flick * st.fire * 1.35);
    { const lit = pic ? 0 : st.fire; (air.u.uBeam as { value: number }).value = lit * (st.mode === "seat" ? 1.7 : 1.9) * (st.mode === "seat" ? 1 : 1 - THREE.MathUtils.smoothstep(camera.position.z, 10.5, 14.5)); motes.u.uAmt.value = (pic ? 0.25 : camera.position.z < 13 ? 1.4 : 0.9) * Math.min(exp, 1.6);
      if (pic || camera.position.z > 13) motes.u.uC.value.setRGB(0.75, 0.82, 0.95); else motes.u.uC.value.setRGB(1, 0.46, 0.15); motes.update(camera, t, h);
      // out of the cave: beams stream from the bright mouth of it, and later from the sun over the headland
      const s = st.t, film = st.mode === "film"; q.copy(shared.uExit.value); if (film && s > 25.5) q.set(-0.055, 0.135, 1).normalize().multiplyScalar(100).add(camera.position); camera.updateMatrixWorld(); q.project(camera); (air.u.uRayAt.value as THREE.Vector2).set(q.x * 0.5 + 0.5, q.y * 0.5 + 0.5); const on = q.z < 1 && Math.abs(q.x) < 2 && Math.abs(q.y) < 2 ? 1 : 0;
      air.u.uRay.value = film ? on * (THREE.MathUtils.smoothstep(s, 17.6, 20.5) * (1 - THREE.MathUtils.smoothstep(s, 25.0, 26.4)) * 0.9 + THREE.MathUtils.smoothstep(s, 28.5, 33) * 0.13) : 0; air.u.uRayMin.value = s > 25.5 ? 1.3 : 0.9; (air.u.uRayC.value as THREE.Color).setRGB(1, 0.95, 0.86); }
    shared.uExp.value = exp; outside.position.copy(camera.position);
    const ox = tall ? 0 : off * 0.13, oy = tall ? off * 0.16 : 0; camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan((fov * RAD) / 2) / (1 + 2 * oy))); camera.setViewOffset(w * (1 + 2 * ox), h * (1 + 2 * oy), 0, 2 * oy * h, w, h); camera.updateProjectionMatrix();
    const px = h / (2 * Math.tan((camera.fov * RAD) / 2)); (sparks.material as THREE.ShaderMaterial).uniforms.uPx.value = px; (dust.material as THREE.ShaderMaterial).uniforms.uPx.value = px;
  }
  function size(W: number, H: number) { w = W; h = H; camera.aspect = W / H; picked = false; }
  /** How much the lens should glow: plenty for a fire in the dark, little for a bright day. */
  const glow = () => (st.mode === "seat" ? 0.8 : st.mode === "picture" ? 0.35 : THREE.MathUtils.lerp(0.85, 0.35, THREE.MathUtils.smoothstep(st.t, 26.5, 31)));
  /** How close the shadow is to reading as something: the nearest shape, and how many degrees off it is. */
  function reads() { let best: { id: Shape; off: number } = { id: "bird", off: 999 }; const turn = ((st.turn % 180) + 180) % 180; for (const s of SHAPES) { let d = turn - s.at; if (d > 90) d -= 180; if (d < -90) d += 180; if (Math.abs(d) < Math.abs(best.off)) best = { id: s.id, off: d }; } return best; }
  return { scene, camera, st, update, size, reads, glow, OUT, TURNED, flame, air, dispose() { shadeRT.dispose(); air.dispose(); free(scene); } };
}
