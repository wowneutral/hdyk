// The vat. A lab bench at night, dressed with real scanned props (CC0, Poly Haven): a steel desk, an old
// television, a radio transceiver, a flight instrument, a microscope, lamps. On the desk, a glass jar of fluid
// holding a brain. The brain's shape is real: it is the FreeSurfer "fsaverage" cortex, an average of MRI scans.
// The television shows, live, the room the brain believes it is sitting in.

import * as THREE from "three";
import gsap from "gsap";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { NOISE } from "./room";

const BASE = import.meta.env.BASE_URL;
const O = new THREE.Vector3(40, 0, 0);            // where the lab sits in the world, far from the study
const DESK = 0.79;

let tvFrame = 0;

export async function buildVat(scene: THREE.Scene) {
  const lab = new THREE.Group();
  lab.position.copy(O); lab.visible = false; scene.add(lab);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const tl = new THREE.TextureLoader();
  const deg = THREE.MathUtils.degToRad;
  const prop = async (id: string, pos: [number, number, number], rotY = 0, scale = 1) => {
    const g = await loader.loadAsync(`${BASE}models/${id}/${id}_1k.gltf`);
    g.scene.position.set(...pos); g.scene.rotation.y = deg(rotY); g.scene.scale.setScalar(scale);
    g.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = m.receiveShadow = true; });
    lab.add(g.scene); return g.scene;
  };

  // ---------------------------------------------------------------- the room: worn concrete floor and wall
  const ct = (k: string, col = false) => { const t = tl.load(`${BASE}tex/concrete_floor_worn_001_${k}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 5); if (col) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const concrete = new THREE.MeshStandardMaterial({ map: ct("diff", true), normalMap: ct("nor_gl"), roughnessMap: ct("rough"), color: 0x8a8f94 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), concrete); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; lab.add(floor);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), concrete.clone()); (wall.material as THREE.MeshStandardMaterial).color.set(0x4c5257); wall.position.set(0, 3, -2.2); wall.receiveShadow = true; lab.add(wall);

  // ---------------------------------------------------------------- props
  const J = new THREE.Vector3(0.38, DESK, 0.08);  // where the jar stands
  const [, tv] = await Promise.all([
    prop("metal_office_desk", [0, 0, 0], 0),
    prop("Television_01", [-0.52, DESK, -0.12], 22),
    prop("vintage_radio_transceiver", [0.98, DESK + 0.11, -0.18], -28),
    prop("vintage_spacecraft_instrument", [0.42, DESK + 0.13, -0.34], -6),
    prop("vintage_microscope", [-0.98, DESK, 0.22], 200),
    prop("desk_lamp_arm_01", [0.86, DESK + 0.09, 0.3], 210),
    prop("hanging_industrial_lamp", [0.1, 3.05, 0.0], 0),
    prop("worn_metal_rack", [-1.75, 0, -1.6], 12),
    prop("metal_tool_chest", [-1.75, 1.04, -1.6], 8),
    prop("metal_stool_01", [0.15, 0, 1.0], 30),
  ]);

  // ---------------------------------------------------------------- the jar
  const R = 0.15, H = 0.34;
  const steel = new THREE.MeshStandardMaterial({ color: 0x8d949a, metalness: 1, roughness: 0.28 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.025, R + 0.035, 0.04, 64), steel); base.position.set(J.x, J.y + 0.02, J.z); base.castShadow = true; lab.add(base);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.02, R + 0.02, 0.035, 64), steel); lid.position.set(J.x, J.y + 0.04 + H + 0.017, J.z); lid.castShadow = true; lab.add(lid);
  const led = new THREE.Mesh(new THREE.TorusGeometry(R + 0.012, 0.004, 8, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.9, 1.1), toneMapped: false }));
  led.rotation.x = Math.PI / 2; led.position.set(J.x, J.y + 0.043, J.z); lab.add(led);
  // thick glass full of faintly green fluid: light is absorbed as it passes through, so the far side looks deeper
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 96, 1, false), new THREE.MeshPhysicalMaterial({
    transmission: 1, roughness: 0.04, ior: 1.18, thickness: 0.012, attenuationColor: new THREE.Color(0x9fe6d6), attenuationDistance: 0.05,
    color: 0xffffff, envMapIntensity: 1.6, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.03,
  }));
  glass.position.set(J.x, J.y + 0.04 + H / 2, J.z); lab.add(glass);

  // ---------------------------------------------------------------- the brain
  const bg = await loader.loadAsync(`${BASE}models/brain.glb`);
  const brainMesh = (() => { let m: THREE.Mesh | null = null; bg.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) m = o as THREE.Mesh; }); return m!; })() as THREE.Mesh;
  const act = { uAct: { value: 0.06 }, uTime: { value: 0 }, uHot: { value: new THREE.Color(0.25, 0.9, 1.0) } };
  const brainMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, color: 0xb87a70, roughness: 0.62, clearcoat: 0.45, clearcoatRoughness: 0.32, sheen: 0.8, sheenColor: new THREE.Color(0xffd2c8), sheenRoughness: 0.5 });
  brainMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, act);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vBP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvBP = position;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vBP; uniform float uAct, uTime; uniform vec3 uHot;\n${NOISE}
        float vein(vec3 p){ vec3 q = p + 0.35 * vec3(fbm3(p * 1.7), fbm3(p * 1.7 + 5.0), fbm3(p * 1.7 + 9.0)); return 1.0 - abs(2.0 * fbm3(q * 2.2) - 1.0); }`)
      // living tissue: blotchy colour, and fine branching blood vessels lying on the surface
      .replace("#include <color_fragment>", `#include <color_fragment>
        float bl = fbm3(vBP * 9.0), v1 = smoothstep(0.955, 0.995, vein(vBP * 4.5)), v2 = smoothstep(0.95, 0.99, vein(vBP * 11.0 + 3.0));
        diffuseColor.rgb *= mix(vec3(0.78, 0.6, 0.58), vec3(1.12, 1.04, 0.98), smoothstep(0.3, 0.65, bl));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.035, 0.05), clamp(v1 * 0.8 + v2 * 0.4, 0.0, 0.85));`)
      // a fine grain in the surface, so the wet light breaks up instead of sliding over plastic
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        { float hgt = fbm3(vBP * 26.0) * 0.012 + v1 * 0.006; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx);
          float det = dot(sx, R1); vec3 grad = sign(det) * (dFdx(hgt) * R1 + dFdy(hgt) * R2); normal = normalize(abs(det) * normal - grad * 0.09); }`)
      // activity: patches of the cortex light up and fade, drifting slowly
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float bn = fbm3(vBP * 7.0 + vec3(0.0, uTime * 0.25, uTime * 0.12)) * fbm3(vBP * 3.0 - uTime * 0.1);
        totalEmissiveRadiance += uHot * smoothstep(0.4, 0.56, bn) * uAct;`);
  };
  brainMesh.material = brainMat; brainMesh.castShadow = true;
  const brain = new THREE.Group(); brain.add(brainMesh);
  brain.scale.setScalar(0.185); brain.position.set(J.x, J.y + 0.04 + H * 0.5, J.z); brain.rotation.y = deg(-35);
  lab.add(brain);

  // electrodes: fine steel needles from the lid into the cortex
  const needle = new THREE.MeshStandardMaterial({ color: 0xc9d1d6, metalness: 1, roughness: 0.2 });
  const tipMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.8, 2.2), toneMapped: false });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.4, r = 0.03 + (i % 3) * 0.018;
    const top = new THREE.Vector3(J.x + Math.cos(a) * r * 1.6, J.y + 0.04 + H, J.z + Math.sin(a) * r * 1.6);
    const tip = new THREE.Vector3(J.x + Math.cos(a) * r, J.y + 0.04 + H * 0.5 + 0.055, J.z + Math.sin(a) * r);
    const len = top.distanceTo(tip);
    const n = new THREE.Mesh(new THREE.CylinderGeometry(0.0008, 0.0008, len, 6), needle);
    n.position.copy(top).lerp(tip, 0.5); n.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().sub(top).normalize()); lab.add(n);
    const t = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 8, 6), tipMat); t.position.copy(tip); lab.add(t);
  }
  // bubbles: small bright beads rising through the fluid
  const BN = 46;
  const bub = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x9ff5ff, emissiveIntensity: 0.25, roughness: 0.1 }), BN);
  const bp = Array.from({ length: BN }, () => { const a = Math.random() * 6.283, r = 0.05 + Math.random() * (R - 0.065); return { x: Math.cos(a) * r, z: Math.sin(a) * r, y: Math.random() * H, s: 0.0012 + Math.random() * 0.0022, v: 0.02 + Math.random() * 0.05 }; });
  lab.add(bub);
  const m4 = new THREE.Matrix4();

  // ---------------------------------------------------------------- cables, with a second skin that carries the pulse
  const rubber = new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 0.55, metalness: 0.1 });
  const pulseMat = new THREE.ShaderMaterial({
    uniforms: { uPulse: { value: 0 }, uColor: { value: new THREE.Color(0.4, 1.8, 2.2) } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uPulse; uniform vec3 uColor; varying vec2 vUv;
      void main(){ float s = smoothstep(0.09, 0.0, abs(vUv.x - uPulse)) * step(0.001, uPulse) * step(uPulse, 0.999); if (s < 0.01) discard; gl_FragColor = vec4(uColor * s * 2.0, s); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const lidTop = new THREE.Vector3(J.x, J.y + 0.04 + H + 0.035, J.z);
  const cable = (from: THREE.Vector3, k: number) => {
    const end = lidTop.clone().add(new THREE.Vector3(Math.cos(k * 2.1) * 0.07, 0, Math.sin(k * 2.1) * 0.07));
    const sag = new THREE.Vector3((from.x + end.x) / 2 + 0.05 * Math.sin(k * 3), DESK + 0.012, (from.z + end.z) / 2 + 0.12 * Math.cos(k));
    const curve = new THREE.CatmullRomCurve3([from, from.clone().lerp(sag, 0.5).setY(DESK + 0.02), sag, end.clone().add(new THREE.Vector3(0, 0.16, 0)).lerp(sag, 0.25), end.clone().add(new THREE.Vector3(0, 0.1, 0)), end]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 90, 0.006, 8), rubber); tube.castShadow = true; lab.add(tube);
    lab.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 90, 0.0075, 8), pulseMat));
  };
  cable(new THREE.Vector3(0.86, DESK + 0.1, -0.1), 0); cable(new THREE.Vector3(0.9, DESK + 0.16, -0.05), 1);
  cable(new THREE.Vector3(0.42, DESK + 0.1, -0.26), 2); cable(new THREE.Vector3(-0.3, DESK + 0.12, -0.22), 3);

  // ---------------------------------------------------------------- the television: what the brain "sees"
  const rt = new THREE.WebGLRenderTarget(640, 480, { type: THREE.HalfFloatType });
  const screenMat = new THREE.ShaderMaterial({
    uniforms: { tRoom: { value: rt.texture }, uTime: { value: 0 }, uAmt: { value: 0 }, uPain: { value: 0 }, uJolt: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D tRoom; uniform float uTime, uAmt, uPain, uJolt; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 c = vUv - 0.5; vec2 uv = 0.5 + c * (1.0 + 0.08 * dot(c, c));                       // the bulge of the tube
        uv.x += (h(vec2(floor(uv.y * 240.0), floor(uTime * 30.0))) - 0.5) * (0.003 + 0.05 * uJolt);
        uv.y = fract(uv.y + uJolt * 0.3 * sin(uTime * 30.0));
        vec3 room = vec3(texture2D(tRoom, uv + vec2(0.0025, 0.0)).r, texture2D(tRoom, uv).g, texture2D(tRoom, uv - vec2(0.0025, 0.0)).b);
        room = room / (1.0 + room * 0.6);
        room = mix(room, room * vec3(1.5, 0.35, 0.3) + vec3(0.3, 0.0, 0.0), uPain);
        float scan = 0.78 + 0.22 * sin(uv.y * 480.0 * 3.14159);
        float roll = 0.9 + 0.1 * smoothstep(0.0, 0.08, abs(fract(uv.y - uTime * 0.11) - 0.5));
        float vig = smoothstep(0.75, 0.25, length(c * vec2(1.0, 1.1)));
        vec3 col = room * scan * roll * (0.35 + 0.65 * vig) * 1.5 + (h(uv * 400.0 + uTime) - 0.5) * 0.025;
        float inb = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
        gl_FragColor = vec4(col * inb * uAmt + vec3(0.012, 0.016, 0.02), 1.0);
      }`,
    toneMapped: false,
  });
  // the picture sits on the tube itself: a sheet with the same edges and the same bulge as the model's glass
  const sg = new THREE.PlaneGeometry(0.383, 0.29, 20, 16);
  { const P = sg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < P.count; i++) { const nx = P.getX(i) / 0.1915, ny = P.getY(i) / 0.145; P.setZ(i, 0.0205 * (1 - nx * nx) * (1 - ny * ny)); }
    sg.computeVertexNormals(); }
  const screen = new THREE.Mesh(sg, screenMat);
  tv.add(screen); screen.position.set(-0.0655, 0.259, 0.1735);
  const tvGlow = new THREE.PointLight(0x9fd8ff, 0, 2.2, 1.8); tv.add(tvGlow); tvGlow.position.set(-0.065, 0.2, 0.55);
  // the set's pale plastic burns out under the lamp, so take it down a little
  tv.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m && m.color && m !== (screenMat as unknown)) m.color.multiplyScalar(0.62); });

  // ---------------------------------------------------------------- light
  const key = new THREE.SpotLight(0xffd9a6, 2.7, 7, 0.62, 0.8, 1.6); key.position.set(0.1, 1.72, 0.0); key.target.position.set(0.12, 0, 0.02); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0006;
  lab.add(key, key.target);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 1.6), toneMapped: false })); bulb.position.set(0.1, 1.74, 0); lab.add(bulb);
  const jarGlow = new THREE.PointLight(0x46dccb, 0.34, 1.8, 2); jarGlow.position.set(J.x, J.y + 0.1, J.z + 0.05); lab.add(jarGlow);
  // light in the fluid itself: a soft teal glow hanging behind the brain, and a cold light on it from behind
  { const cv = document.createElement("canvas"); cv.width = cv.height = 128; const x = cv.getContext("2d")!, gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(90,235,215,0.55)"); gr.addColorStop(0.45, "rgba(40,150,150,0.2)"); gr.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.7 }));
    sp.scale.set(0.62, 0.72, 1); sp.position.set(J.x, J.y + 0.04 + H * 0.5, J.z - 0.02); lab.add(sp);
    const back = new THREE.PointLight(0x7ff5e6, 0.5, 0.7, 2); back.position.set(J.x - 0.06, J.y + 0.04 + H * 0.72, J.z - 0.13); lab.add(back); }
  const rim = new THREE.PointLight(0x2f86ff, 3.2, 8, 1.6); rim.position.set(-2.2, 1.9, -1.4); lab.add(rim);
  lab.add(new THREE.HemisphereLight(0x16222e, 0x050403, 0.3));

  // ---------------------------------------------------------------- signals
  let tlPulse: gsap.core.Timeline | null = null;
  function signal(color = new THREE.Color(0.4, 1.8, 2.2)) {
    pulseMat.uniforms.uColor.value.copy(color);
    tlPulse?.kill();
    const tl2 = (tlPulse = gsap.timeline());
    tl2.fromTo(pulseMat.uniforms.uPulse, { value: 0.001 }, { value: 0.998, duration: 0.9, ease: "power1.in" });
    tl2.add(() => {
      gsap.fromTo(act.uAct, { value: 2.6 }, { value: 0.06, duration: 2.2, ease: "power2.out" });
      gsap.fromTo(jarGlow, { intensity: 1.4 }, { intensity: 0.12, duration: 1.4 });
      gsap.fromTo(screenMat.uniforms.uJolt, { value: 1 }, { value: 0, duration: 0.5 });
    });
    return tl2;
  }
  function pain() {
    signal(new THREE.Color(2.2, 0.4, 0.3)).add(() => {
      act.uHot.value.setRGB(1.6, 0.25, 0.15);
      gsap.fromTo(screenMat.uniforms.uPain, { value: 1 }, { value: 0, duration: 1.8, ease: "power2.out" });
      gsap.delayedCall(1.8, () => act.uHot.value.setRGB(0.25, 0.9, 1.0));
    });
  }

  const roomCam = new THREE.PerspectiveCamera(46, 4 / 3, 0.05, 60);
  roomCam.position.set(2.35, 1.45, 2.6); roomCam.lookAt(0.3, 1.0, -1.2);

  return {
    lab, brain, rt, roomCam, signal, pain, screenMat,
    amount: { value: 0 },
    update(t: number, dt: number) {
      if (!lab.visible) return;
      act.uTime.value = t; screenMat.uniforms.uTime.value = t; screenMat.uniforms.uAmt.value = this.amount.value;
      tvGlow.intensity = this.amount.value * (0.22 + 0.06 * Math.sin(t * 23) * Math.sin(t * 7.1));
      brain.position.y = J.y + 0.04 + H * 0.5 + Math.sin(t * 0.7) * 0.006;
      brain.rotation.y = deg(-35) + Math.sin(t * 0.21) * 0.25;
      for (let i = 0; i < BN; i++) {
        const b = bp[i]; b.y += b.v * dt; if (b.y > H - 0.01) b.y = 0.01;
        m4.makeScale(b.s, b.s, b.s).setPosition(J.x + b.x + Math.sin(t * 2 + i) * 0.003, J.y + 0.04 + b.y, J.z + b.z); bub.setMatrixAt(i, m4);
      }
      bub.instanceMatrix.needsUpdate = true;
    },
    /** Draw the study into the television. Called by the stage before its main render. */
    renderRoom(renderer: THREE.WebGLRenderer, sc: THREE.Scene, before: () => void, after: () => void) {
      if (!lab.visible || this.amount.value <= 0.001) return;
      // an old television refreshes slowly anyway: draw the feed on every second frame to keep things smooth
      if ((tvFrame++ & 1) === 1) return;
      lab.visible = false; before();
      renderer.setRenderTarget(rt); renderer.render(sc, roomCam); renderer.setRenderTarget(null);
      after(); lab.visible = true;
    },
  };
}
