// The vat. A laboratory of about 1960: a steel desk under one lamp, a wall of computer with its tapes turning, and on
// the desk a glass jar of fluid holding a brain. The brain's shape is real: it is the FreeSurfer "fsaverage" cortex, an
// average of MRI scans. The television shows, live, the room the brain believes it is sitting in. The furniture is
// scanned (Poly Haven, CC0), the computer is built in code, and the light is stored on every point, as in the study.

import * as THREE from "three";
import gsap from "gsap";
import WIRES from "./labwires.json";
import { makeLamps, NOISE } from "./light";
import { loadPack } from "./pack";
import { loadSet } from "./surfaces";

const O = new THREE.Vector3(40, 0, 0);            // where the lab sits in the world, far from the study
const DESK = 0.79, FRONT = -1.53;                 // the top of the desk; the front of the computer
const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).add(O);

let tvFrame = 0;

export async function buildVat(scene: THREE.Scene, manager: THREE.LoadingManager) {
  const lab = new THREE.Group(); lab.position.copy(O); scene.add(lab);
  const deg = THREE.MathUtils.degToRad, solid = { value: 0 }, lamps = makeLamps(), chart = makeChart();
  // the four stored lights are, here: the lamp over the desk, the jar, the television, and a cold light from the door
  lamps.uFireP.value = at(0.1, 1.8, 0); lamps.uCandP.value = [new THREE.Vector4(O.x + 0.38, 0.98, 0.08, 1), ...[0, 1, 2].map(() => new THREE.Vector4(O.x, 50, 0, 0))];
  lamps.uBoxA.value = at(-4.2, 0, -2.25); lamps.uBoxB.value = at(4.2, 3.3, 4.6); lamps.uBoxC.value = at(0.9, 1.25, 1.5);
  const { pivots } = await loadSet("lab", manager, lamps, { burn: () => solid, home: () => lab, drawn: { eeg: chart.texture } });

  // ---------------------------------------------------------------- the jar
  const J = new THREE.Vector3(0.38, DESK, 0.08), R = 0.15, H = 0.34;
  const steel = new THREE.MeshStandardMaterial({ color: 0x8d949a, metalness: 1, roughness: 0.3 });
  // steel round the side, dull black inside, so the lamp overhead doesn't flare in it
  const base = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.025, R + 0.035, 0.04, 64), [steel, new THREE.MeshStandardMaterial({ color: 0x0b1315, roughness: 0.85, envMapIntensity: 0.4 }), steel]); base.position.set(J.x, J.y + 0.0205, J.z); lab.add(base);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.02, R + 0.02, 0.035, 64), steel); lid.position.set(J.x, J.y + 0.04 + H + 0.017, J.z); lab.add(lid);
  const led = new THREE.Mesh(new THREE.TorusGeometry(R + 0.012, 0.0035, 8, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 1.5, 1.6), toneMapped: false })); led.rotation.x = Math.PI / 2; led.position.set(J.x, J.y + 0.043, J.z); lab.add(led);
  // the fluid: add up the light that hangs in it along each line of sight, brightest over the ring and under the lid
  const fluidU = { uC: { value: at(J.x, J.y + 0.04, J.z) }, uRing: { value: new THREE.Color() }, uLid: { value: new THREE.Color() }, uTime: { value: 0 } };
  const fluid = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 96, 1, false), new THREE.ShaderMaterial({ uniforms: fluidU, transparent: true, depthWrite: false, toneMapped: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform vec3 uC, uRing, uLid; uniform float uTime; varying vec3 vW;
      void main(){ vec3 o = cameraPosition - uC, d = normalize(vW - cameraPosition); const float R = ${R.toFixed(3)}, H = ${H.toFixed(3)};
        float a = dot(d.xz, d.xz), b = dot(o.xz, d.xz), q = b * b - a * (dot(o.xz, o.xz) - R * R); if (q <= 0.0) discard; q = sqrt(q); float y0 = -o.y / d.y, y1 = (H - o.y) / d.y, t0 = max((-b - q) / a, min(y0, y1)), t1 = min((-b + q) / a, max(y0, y1)), len = max(0.0, t1 - t0); vec3 s = vec3(0.0);
        for (float i = 0.0; i < 8.0; i++) { vec3 p = o + d * mix(t0, t1, (i + 0.5) / 8.0); float r = length(p.xz) / R; s += uRing * (exp(-p.y * 15.0) * (0.30 + 0.9 * r * r) + 0.020) + uLid * exp(-(H - p.y) * 11.0) * exp(-r * r * 2.6); }
        gl_FragColor = vec4(s * len / 8.0 * 2.7, 1.0 - exp(-len * 1.1)); }` }));
  fluid.position.set(J.x, J.y + 0.04 + H / 2, J.z); fluid.renderOrder = 3; lab.add(fluid);
  // the glass itself only adds what it reflects, once on the near side and more faintly on the far side
  for (const side of [THREE.BackSide, THREE.FrontSide]) {
    const m = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.04, metalness: 0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side, envMapIntensity: side === THREE.FrontSide ? 1.5 : 0.7 });
    m.onBeforeCompile = (sh) => { sh.uniforms.uRing = fluidU.uRing; sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uRing;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n{ float e = 1.0 - abs(dot(normalize(vViewPosition), normal)); totalEmissiveRadiance += uRing * (0.22 * pow(e, 3.0) + 0.004); }"); };
    const g = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.004, R + 0.004, H, 96, 1, true), m); g.position.copy(fluid.position); g.renderOrder = side === THREE.FrontSide ? 5 : 2; lab.add(g);
  }

  // ---------------------------------------------------------------- the brain
  const bg = await loadPack("brain", manager);
  const brainMesh = (() => { let m: THREE.Mesh | null = null; bg.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) m = o as THREE.Mesh; }); return m!; })() as THREE.Mesh;
  const act = { uAct: { value: 0.06 }, uTime: { value: 0 }, uHot: { value: new THREE.Color(0.25, 0.9, 1.0) }, uTopC: { value: new THREE.Color() }, uRingC: { value: new THREE.Color() }, uAmbC: { value: new THREE.Color() } };
  // its colour, its blood vessels, and the way light sinks into it and comes back redder were all ray traced and stored
  // on its points, once for the lamp in the lid, once for the ring, and once for the room. What is left to do live is the wet shine
  const brainMat = new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.42, clearcoat: 0.42, clearcoatRoughness: 0.17, specularIntensity: 0.6, envMapIntensity: 0.8 });
  brainMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, act);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 _top, _ring, _amb; varying vec3 vBP; varying vec4 vT, vR, vA; vec4 undo(vec4 e){ vec3 q = e.rgb * e.rgb; return vec4(q / (1.0 - min(q, vec3(0.996))), e.a); }").replace("#include <begin_vertex>", "#include <begin_vertex>\nvBP = position; vT = undo(_top); vR = undo(_ring); vA = undo(_amb);");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vBP; varying vec4 vT, vR, vA; uniform float uAct, uTime; uniform vec3 uHot, uTopC, uRingC, uAmbC;\n${NOISE}`)
      // a fine grain in the surface, so the wet light breaks up instead of sliding over plastic
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        { float hgt = fbm3(vBP * 34.0) * 0.010 + vT.a * 0.004; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx);
          float det = dot(sx, R1); vec3 grad = sign(det) * (dFdx(hgt) * R1 + dFdy(hgt) * R2); normal = normalize(abs(det) * normal - grad * 0.09); }`)
      // activity: patches of the cortex light up and fade, drifting slowly
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float bn = fbm3(vBP * 7.0 + vec3(0.0, uTime * 0.25, uTime * 0.12)) * fbm3(vBP * 3.0 - uTime * 0.1);
        totalEmissiveRadiance += uHot * smoothstep(0.4, 0.56, bn) * uAct + vT.rgb * uTopC + vR.rgb * uRingC + vA.rgb * uAmbC;`)
      // down in the folds there is nothing to reflect
      .replace("#include <aomap_fragment>", "#include <aomap_fragment>\n{ float sh = vA.a * vA.a; reflectedLight.directSpecular *= sh; reflectedLight.indirectSpecular *= sh; clearcoatSpecularDirect *= sh; clearcoatSpecularIndirect *= sh; }");
  };
  brainMesh.material = brainMat;
  const brain = new THREE.Group(); brain.add(brainMesh); brain.scale.setScalar(0.185); brain.position.set(J.x, J.y + 0.04 + H * 0.5, J.z); brain.rotation.y = deg(-35); lab.add(brain);

  // electrodes: fine steel needles from the lid into the cortex
  const needle = new THREE.MeshStandardMaterial({ color: 0xc9d1d6, metalness: 1, roughness: 0.4 }), tipMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.8, 2.2), toneMapped: false });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.4, r = 0.03 + (i % 3) * 0.018, top = new THREE.Vector3(J.x + Math.cos(a) * r * 1.6, J.y + 0.04 + H, J.z + Math.sin(a) * r * 1.6), tip = new THREE.Vector3(J.x + Math.cos(a) * r, J.y + 0.04 + H * 0.5 + 0.055, J.z + Math.sin(a) * r);
    const n = new THREE.Mesh(new THREE.CylinderGeometry(0.0010, 0.0010, top.distanceTo(tip), 8), needle); n.position.copy(top).lerp(tip, 0.5); n.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().sub(top).normalize()); lab.add(n);
    const t = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 8, 6), tipMat); t.position.copy(tip); lab.add(t);
  }
  // bubbles: small bright beads rising through the fluid
  const BN = 46, bub = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x9ff5ff, emissiveIntensity: 0.22, roughness: 0.1 }), BN);
  const bp = Array.from({ length: BN }, () => { const a = Math.random() * 6.283, r = 0.05 + Math.random() * (R - 0.065); return { x: Math.cos(a) * r, z: Math.sin(a) * r, y: Math.random() * H, s: 0.0011 + Math.random() * 0.0019, v: 0.02 + Math.random() * 0.05 }; }); lab.add(bub);
  const m4 = new THREE.Matrix4();

  // ---------------------------------------------------------------- the wires wear a second skin, which carries the pulse
  const pulseMat = new THREE.ShaderMaterial({
    uniforms: { uPulse: { value: 0 }, uColor: { value: new THREE.Color(0.4, 1.8, 2.2) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uPulse; uniform vec3 uColor; varying vec2 vUv; void main(){ float s = smoothstep(0.09, 0.0, abs((1.0 - vUv.x) - uPulse)) * step(0.001, uPulse) * step(uPulse, 0.999); if (s < 0.01) discard; gl_FragColor = vec4(uColor * s * 2.0, s); }`,
  });
  for (const w of WIRES as number[][][]) lab.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(w.map((p) => new THREE.Vector3(p[0], p[1], p[2]))), 110, 0.0074, 8), pulseMat));

  // ---------------------------------------------------------------- the computer thinks: panels of small lamps, and tape that starts and stops
  const panel = { uTime: act.uTime, uBurst: { value: 0 }, uTint: { value: new THREE.Color(1, 0.55, 0.16) } };
  const lampsMat = new THREE.ShaderMaterial({ uniforms: panel, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `varying vec2 vUv; varying float vK; void main(){ vUv = uv; vK = modelMatrix[3].x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `uniform float uTime, uBurst; uniform vec3 uTint; varying vec2 vUv; varying float vK;
      float h(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      void main(){ vec2 g = vUv * vec2(20.0, 15.0), id = floor(g), f = fract(g) - 0.5; float gap = step(0.5, mod(id.y, 4.0)) * step(0.5, mod(id.x, 7.0)); if (gap < 0.5) discard;       // lamps in blocks, the way registers are
        float row = floor(id.y / 4.0), rate = row < 1.0 ? 2.2 : row < 2.0 ? 7.0 : row < 3.0 ? 1.1 : 13.0, tick = floor(uTime * rate + h(vec3(id.yx, vK)) * 0.6), on = step(row > 2.5 ? 0.52 : 0.62 - 0.35 * uBurst, h(vec3(id, tick + vK)));
        float r = length(f), lens = smoothstep(0.30, 0.24, r); vec3 tint = h(vec3(id.x, id.y, 7.0 + vK)) > 0.93 ? vec3(1.0, 0.10, 0.05) : row < 1.0 ? vec3(0.45, 1.0, 0.55) : uTint;
        float glow = exp(-r * r * 26.0) * on; vec3 c = tint * (glow * 2.6 + lens * on * 1.6) + vec3(1.0, 0.92, 0.8) * lens * on * smoothstep(0.16, 0.0, r) * 1.6 + lens * (1.0 - on) * vec3(0.05, 0.028, 0.014); gl_FragColor = vec4(c * (0.75 + 0.8 * uBurst), clamp(lens + glow * 0.5, 0.0, 1.0)); }` });
  for (const x of [-0.56, 0.05]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.56), lampsMat); p.position.set(x, 1.635, FRONT + 0.0072); lab.add(p); }
  const reel = { v: [0, 0], a: [0, 0], next: [1, 2.4] };

  // ---------------------------------------------------------------- the television: what the brain "sees"
  const rt = new THREE.WebGLRenderTarget(640, 480, { type: THREE.HalfFloatType });
  const screenMat = new THREE.ShaderMaterial({
    uniforms: { tRoom: { value: rt.texture }, uTime: { value: 0 }, uAmt: { value: 0 }, uPain: { value: 0 }, uJolt: { value: 0 } }, toneMapped: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D tRoom; uniform float uTime, uAmt, uPain, uJolt; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 c = vUv - 0.5; vec2 uv = 0.5 + c * (1.0 + 0.08 * dot(c, c));                       // the bulge of the tube
        uv.x += (h(vec2(floor(uv.y * 240.0), floor(uTime * 30.0))) - 0.5) * (0.0012 + 0.05 * uJolt);
        uv.y = fract(uv.y + uJolt * 0.3 * sin(uTime * 30.0));
        vec3 room = vec3(texture2D(tRoom, uv + vec2(0.0025, 0.0)).r, texture2D(tRoom, uv).g, texture2D(tRoom, uv - vec2(0.0025, 0.0)).b) * 1.7;
        room = room / (1.0 + room * 0.6);
        room = mix(room, room * vec3(1.5, 0.35, 0.3) + vec3(0.3, 0.0, 0.0), uPain);
        float fine = smoothstep(0.9, 0.3, fwidth(uv.y) * 480.0);                        // from across the room the lines are too fine to see
        float scan = 0.80 + 0.22 * fine * sin(uv.y * 480.0 * 3.14159);
        float roll = 0.9 + 0.1 * smoothstep(0.0, 0.08, abs(fract(uv.y - uTime * 0.11) - 0.5));
        float vig = smoothstep(0.75, 0.25, length(c * vec2(1.0, 1.1)));
        vec3 col = room * scan * roll * (0.35 + 0.65 * vig) * 1.5 + (h(uv * 400.0 + uTime) - 0.5) * 0.012;
        float inb = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
        gl_FragColor = vec4(col * inb * uAmt + vec3(0.012, 0.016, 0.02), 1.0);
      }`,
  });
  // the picture sits on the tube itself: a sheet with the same edges and the same bulge as the model's glass
  const sg = new THREE.PlaneGeometry(0.383, 0.29, 20, 16);
  { const P = sg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < P.count; i++) { const nx = P.getX(i) / 0.1915, ny = P.getY(i) / 0.145; P.setZ(i, 0.0205 * (1 - nx * nx) * (1 - ny * ny)); }
    sg.computeVertexNormals(); }
  const tv = new THREE.Group(); tv.position.set(-0.52, DESK, -0.12); tv.rotation.y = deg(22); lab.add(tv);
  const screen = new THREE.Mesh(sg, screenMat); screen.position.set(-0.0655, 0.259, 0.1735); tv.add(screen);

  // ---------------------------------------------------------------- light for the few things that move, and the glow in the air
  const key = new THREE.SpotLight(0xffc98c, 1.2, 7, 0.62, 0.8, 1.6); key.position.set(0.1, 1.72, 0); key.target.position.set(0.12, 0, 0.02); lab.add(key, key.target);
  const tvGlow = new THREE.PointLight(0xffc89a, 0, 2.2, 1.8); tv.add(tvGlow); tvGlow.position.set(-0.065, 0.2, 0.55);
  const jarGlow = new THREE.PointLight(0x46dccb, 0.34, 1.8, 2); jarGlow.position.set(J.x, J.y + 0.1, J.z + 0.05); lab.add(jarGlow);
  const back = new THREE.PointLight(0xfff0dc, 0.032, 0.6, 2); back.position.set(J.x + 0.03, J.y + 0.04 + H - 0.055, J.z + 0.05); lab.add(back);
  const rim = new THREE.PointLight(0x5f9dff, 2.2, 8, 1.6); rim.position.set(-3.2, 1.7, 0.9); lab.add(rim, new THREE.HemisphereLight(0x1d3038, 0x0f2a28, 0.5));
  // a soft teal glow in the air round the jar
  const glow = (() => { const cv = document.createElement("canvas"); cv.width = cv.height = 128; const x = cv.getContext("2d")!, gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(90,235,215,0.55)"); gr.addColorStop(0.45, "rgba(40,150,150,0.2)"); gr.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    // it fades to nothing where the sheet would cut through the foot of the jar, so no edge shows there
    const cut = x.createLinearGradient(0, 56, 0, 92); cut.addColorStop(0, "#000"); cut.addColorStop(1, "rgba(0,0,0,0)"); x.globalCompositeOperation = "destination-in"; x.fillStyle = cut; x.fillRect(0, 0, 128, 128);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.7 })); sp.scale.set(0.60, 0.70, 1); sp.position.set(J.x, J.y + 0.04 + H * 0.5, J.z - 0.02); lab.add(sp); return sp; })();
  // the cone of the lamp, hanging in the dusty air
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 1.02, 1.32, 48, 1, true), new THREE.ShaderMaterial({ uniforms: { uTime: act.uTime, uAmt: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `uniform float uTime, uAmt; varying vec3 vW; ${NOISE}
      void main(){ vec3 L = vec3(${(O.x + 0.1).toFixed(2)}, 2.08, 0.0), o = cameraPosition, d = vW - o; float len = length(d); d /= len; float s = 0.0, n = 22.0, j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)) + uTime * 7.0));
        float a = max(0.0, len - 3.2); for (float i = 0.0; i < n; i++) { vec3 p = o + d * mix(a, len, (i + j) / n); vec3 q = p - L; float h = -q.y; if (h < 0.34 || p.y < 0.80) continue; float r = length(q.xz) / h; s += smoothstep(0.80, 0.42, r) / (0.35 + h * h) * (0.45 + 0.9 * fbm3(p * 2.6 + vec3(0.0, uTime * 0.05, uTime * 0.03))); }
        gl_FragColor = vec4(vec3(1.0, 0.76, 0.48) * s * (len - a) / n * 0.034 * uAmt, 1.0); }` }));
  cone.position.set(0.1, 1.46, 0); cone.renderOrder = 6; cone.frustumCulled = false; lab.add(cone);

  // ---------------------------------------------------------------- signals
  const jar = { v: 1 }, TEAL = new THREE.Color(0.17, 0.8, 0.72), RED = new THREE.Color(1.0, 0.22, 0.14), jarC = TEAL.clone(); let tlPulse: gsap.core.Timeline | null = null;
  function signal(color = new THREE.Color(0.4, 1.8, 2.2)) {
    pulseMat.uniforms.uColor.value.copy(color);
    tlPulse?.kill(); const tl2 = (tlPulse = gsap.timeline());
    gsap.fromTo(panel.uBurst, { value: 1 }, { value: 0, duration: 2.6, ease: "power2.out" });
    tl2.fromTo(pulseMat.uniforms.uPulse, { value: 0.001 }, { value: 0.998, duration: 0.9, ease: "power1.in" });
    tl2.add(() => {
      gsap.fromTo(act.uAct, { value: 2.6 }, { value: 0.06, duration: 2.2, ease: "power2.out" });
      gsap.fromTo(jar, { v: 3.4 }, { v: 1, duration: 1.8, ease: "power2.out" }); chart.jolt();
      gsap.fromTo(screenMat.uniforms.uJolt, { value: 1 }, { value: 0, duration: 0.5 });
    });
    return tl2;
  }
  function pain() {
    signal(new THREE.Color(2.2, 0.4, 0.3)).add(() => {
      act.uHot.value.setRGB(1.6, 0.25, 0.15); jarC.copy(RED); gsap.to(jarC, { r: TEAL.r, g: TEAL.g, b: TEAL.b, duration: 1.4, delay: 0.7 });
      gsap.fromTo(screenMat.uniforms.uPain, { value: 1 }, { value: 0, duration: 1.8, ease: "power2.out" });
      gsap.delayedCall(1.8, () => act.uHot.value.setRGB(0.25, 0.9, 1.0));
    });
  }

  /** How bright each of the four stored lights is. */
  const LEVEL = { lamp: 0.75, jar: 3.4, tv: 1.8, cold: 1.0, lid: 1.0, ring: 1.0 };
  const roomCam = new THREE.PerspectiveCamera(46, 4 / 3, 0.05, 60);
  roomCam.position.set(2.35, 1.45, 2.6); roomCam.lookAt(0.3, 1.0, -1.2);
  /** The colour of the light the television throws: the study's, so it dims when the fire goes out and brightens by day. */
  const seen = new THREE.Color(1, 0.66, 0.4);

  return {
    lab, brain, rt, roomCam, LEVEL, signal, pain, screenMat, lamps, seen, pivots, glow,
    amount: { value: 0 },
    update(t: number, dt: number) {
      act.uTime.value = t; lamps.uTime.value = t; screenMat.uniforms.uTime.value = t; screenMat.uniforms.uAmt.value = this.amount.value;
      const f = 0.9 + 0.1 * Math.sin(t * 23) * Math.sin(t * 7.1), tvl = this.amount.value * f, hum = 1 + 0.012 * Math.sin(t * 47) + 0.02 * Math.sin(t * 1.7);
      lamps.uFireC.value.setRGB(1.0, 0.74, 0.44).multiplyScalar(LEVEL.lamp * hum); lamps.uCandC.value.copy(jarC).multiplyScalar(LEVEL.jar * jar.v * (1 + 0.05 * Math.sin(t * 1.3)));
      lamps.uMoonC.value.copy(seen).multiplyScalar(LEVEL.tv * tvl); lamps.uSkyC.value.setRGB(1, 1, 1).multiplyScalar(LEVEL.cold + 0.5 * panel.uBurst.value); lamps.uBeamC.value.setRGB(0, 0, 0);
      tvGlow.color.copy(seen); tvGlow.intensity = tvl * 0.3; jarGlow.color.copy(jarC); jarGlow.intensity = 0.34 * jar.v; fluidU.uRing.value.copy(jarC).multiplyScalar(0.55 * jar.v); fluidU.uLid.value.setRGB(0.9, 0.95, 0.85).multiplyScalar(0.34 * hum);
      act.uTopC.value.setRGB(1.0, 0.93, 0.82).multiplyScalar(LEVEL.lid * hum); act.uRingC.value.copy(jarC).multiplyScalar(LEVEL.ring * jar.v); act.uAmbC.value.setRGB(0.10, 0.11, 0.13); (glow.material as THREE.SpriteMaterial).opacity = Math.min(1, 0.55 + 0.15 * jar.v);
      brain.position.y = J.y + 0.04 + H * 0.5 + Math.sin(t * 0.7) * 0.006; brain.rotation.y = deg(-35) + Math.sin(t * 0.21) * 0.25;
      for (let i = 0; i < BN; i++) { const b = bp[i]; b.y += b.v * dt; if (b.y > H - 0.01) b.y = 0.01; m4.makeScale(b.s, b.s, b.s).setPosition(J.x + b.x + Math.sin(t * 2 + i) * 0.003, J.y + 0.04 + b.y, J.z + b.z); bub.setMatrixAt(i, m4); }
      bub.instanceMatrix.needsUpdate = true;
      // tape drives run in bursts: search forward, stop dead, creep back
      for (let k = 0; k < 2; k++) { reel.next[k] -= dt; if (reel.next[k] < 0) { const r = Math.random(); reel.v[k] = r < 0.3 ? 0 : r < 0.75 ? 5.5 : -3.2; reel.next[k] = 0.5 + Math.random() * 2.6; } reel.a[k] += (reel.v[k] - 0) * dt; for (const i of [0, 1]) { const p = pivots[`reel_${k ? 3 : 0}${i}`]; if (p) p.rotation.z = -reel.a[k] * (i ? 1.0 : 0.72) + i; } }
    },
    /** Draw the study into the television, through a camera hidden in the corner of the room. */
    renderRoom(renderer: THREE.WebGLRenderer, study: THREE.Scene) {
      if (this.amount.value <= 0.001) return;
      if ((tvFrame++ & 1) === 1) return;                             // an old television refreshes slowly anyway
      renderer.setRenderTarget(rt); renderer.render(study, roomCam); renderer.setRenderTarget(null);
    },
  };
}

/** The chart on the clipboard: eight traces of brain waves, which jump when you send a signal. */
function makeChart() {
  const cv = document.createElement("canvas"); cv.width = 768; cv.height = 1006; const x = cv.getContext("2d")!, texture = new THREE.CanvasTexture(cv); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  function draw(hit: number) {
    x.fillStyle = "#d9d3c2"; x.fillRect(0, 0, 768, 1006); x.lineWidth = 1;
    for (let i = 0; i <= 32; i++) { x.strokeStyle = i % 4 ? "rgba(178,96,72,0.13)" : "rgba(178,96,72,0.28)"; x.beginPath(); x.moveTo(i * 24, 0); x.lineTo(i * 24, 1006); x.stroke(); }
    for (let i = 0; i <= 42; i++) { x.strokeStyle = i % 4 ? "rgba(178,96,72,0.13)" : "rgba(178,96,72,0.28)"; x.beginPath(); x.moveTo(0, i * 24); x.lineTo(768, i * 24); x.stroke(); }
    for (let k = 0; k < 8; k++) { const y0 = 150 + k * 102, p = Math.random() * 9, q = 0.9 + Math.random() * 0.4; x.strokeStyle = "rgba(24,28,44,0.88)"; x.lineWidth = 2; x.beginPath();
      for (let i = 0; i <= 690; i += 2) { const u = i / 690, burst = Math.exp(-(((u - 0.62) / 0.09) ** 2)) * hit, a = Math.sin(i * 0.155 * q + p) * (5 + 6 * Math.sin(i * 0.013 + p)) + Math.sin(i * 0.41 + p * 2) * 2.5 + (Math.random() - 0.5) * 4, y = y0 + a * (1 + burst * 3.4) + burst * 20 * Math.sin(i * 0.31 + k); if (i) x.lineTo(40 + i, y); else x.moveTo(40, y); } x.stroke(); }
    texture.needsUpdate = true;
  }
  draw(0); return { texture, jolt: () => draw(1) };
}
