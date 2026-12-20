// The stage: renderer, the camera rig, and the set pieces each chapter needs on top of the room.

import * as THREE from "three";
import gsap from "gsap";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";
import { Text } from "troika-three-text";
import serifItalic from "@fontsource/im-fell-english/files/im-fell-english-latin-400-italic.woff?url";
import { buildRoom, NOISE, type Room } from "./room";
import { buildFx } from "./fx";

export type Shot = { pos: [number, number, number]; target: [number, number, number]; fov?: number };

export const SHOTS = {
  window: { pos: [1.55, 1.55, 0.6], target: [2.0, 1.95, -3.2], fov: 38 },
  home: { pos: [2.55, 1.45, 2.9], target: [-0.15, 0.85, -1.0], fov: 44 },
  pick: { pos: [2.75, 1.6, 3.05], target: [0.15, 0.95, -0.9], fov: 48 },
  fire: { pos: [0.35, 0.95, 0.75], target: [-0.95, 0.5, -1.6], fov: 40 },
  chain: { pos: [0.9, 1.15, 1.7], target: [-0.55, 0.85, -1.2], fov: 44 },
  paper: { pos: [2.15, 1.3, 0.15], target: [1.66, 0.72, -0.5], fov: 36 },
  chair: { pos: [2.1, 1.35, 1.6], target: [0.6, 0.6, -0.6], fov: 40 },
  moon: { pos: [1.5, 1.45, 0.3], target: [2.0, 2.0, -3.4], fov: 36 },
  clock: { pos: [-0.75, 1.5, -0.35], target: [-1.5, 1.4, -1.6], fov: 36 },
  dream: { pos: [2.5, 1.45, 2.5], target: [0.85, 1.05, -1.2], fov: 46 },
  demon: { pos: [2.4, 1.5, 2.7], target: [-0.1, 0.95, -1.0], fov: 48 },
  void: { pos: [2.4, 1.5, 2.7], target: [0.6, 1.05, -0.3], fov: 48 },
  vat: { pos: [8.5, 5.2, 11.5], target: [0.2, 1.6, 0.3], fov: 38 },
  vatClose: { pos: [5.6, 3.2, 8.2], target: [0.3, 1.4, 0.2], fov: 40 },
} satisfies Record<string, Shot>;

export async function buildStage(canvas: HTMLCanvasElement, onProgress: (p: number) => void) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false, depth: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;   // nothing that casts a shadow moves, so draw the shadows once
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020203);
  const camera = new THREE.PerspectiveCamera(44, 1, 0.05, 60);

  const manager = new THREE.LoadingManager();
  manager.onProgress = (_u, loaded, total) => onProgress(loaded / total);
  const room = await buildRoom(scene, manager);
  const fx = buildFx(renderer, scene, camera, room.moon);
  fx.split.setState = (d) => room.setDream(d);

  // ------------------------------------------------------------ camera rig: shots, a hand-held drift, the pointer
  const rig = { pos: new THREE.Vector3(...SHOTS.window.pos), target: new THREE.Vector3(...SHOTS.window.target), fov: SHOTS.window.fov, shake: 1, offset: 1 };
  const pointer = new THREE.Vector2(), pointerS = new THREE.Vector2();
  window.addEventListener("pointermove", (e) => pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  function shot(s: Shot, dur = 2.4, ease = "power3.inOut") {
    const d = reduce.matches ? 0.01 : dur;
    gsap.to(rig.pos, { x: s.pos[0], y: s.pos[1], z: s.pos[2], duration: d, ease, overwrite: true });
    gsap.to(rig.target, { x: s.target[0], y: s.target[1], z: s.target[2], duration: d, ease, overwrite: true });
    return gsap.to(rig, { fov: s.fov ?? 44, duration: d, ease, overwrite: "auto" });
  }

  // ------------------------------------------------------------ the room as dust: for the last doubt
  const cloud = makeCloud(room);
  scene.add(cloud.points);
  const cogito = makeCogito();
  scene.add(cogito);

  // ------------------------------------------------------------ the vat
  const vat = makeVat();
  vat.group.visible = false;
  scene.add(vat.group);

  // ------------------------------------------------------------ reasons written into the air
  const chain = makeChain(scene);

  // ------------------------------------------------------------ size, loop, performance
  let w = 1, h = 1;
  function resize() {
    w = canvas.clientWidth; h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    fx.setSize(w, h);
    camera.aspect = w / h;
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  const clock = new THREE.Clock();
  let slow = 0, dprStep = 0;
  const snaps: ((s: string) => void)[] = [];
  const tmp = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  const listeners: ((t: number) => void)[] = [];

  const frame = () => {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    room.update(t, dt);
    cloud.update(t);
    vat.update(t, dt);
    (cogito.material as THREE.ShaderMaterial).uniforms.uTime.value = t;

    // camera: shot + slow hand-held drift + a little pointer parallax
    pointerS.lerp(reduce.matches ? new THREE.Vector2() : pointer, 0.04);
    const s = reduce.matches ? 0 : rig.shake;
    const portrait = camera.aspect < 0.8;
    const ox = portrait ? 0 : rig.offset * 0.13, oy = portrait ? rig.offset * 0.17 : 0;
    const baseFov = rig.fov * (portrait ? 1.55 : 1);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(baseFov) / 2) / (1 + 2 * oy)));
    camera.setViewOffset(w * (1 + 2 * ox), h * (1 + 2 * oy), 0, 2 * oy * h, w, h);
    camera.updateProjectionMatrix();
    camera.position.copy(rig.pos);
    camera.lookAt(rig.target);
    right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
    camera.position.addScaledVector(right, pointerS.x * 0.12 + Math.sin(t * 0.31) * 0.02 * s).addScaledVector(up, pointerS.y * 0.06 + Math.sin(t * 0.43 + 1.0) * 0.012 * s);
    tmp.copy(rig.target).addScaledVector(right, Math.sin(t * 0.21) * 0.03 * s).addScaledVector(up, Math.cos(t * 0.27) * 0.015 * s);
    camera.lookAt(tmp);

    listeners.forEach((f) => f(t));
    fx.composer.render(dt);
    if (snaps.length) { const url = renderer.domElement.toDataURL("image/jpeg", 0.92); snaps.splice(0).forEach((f) => f(url)); }

    // if frames are slow for a few seconds, render fewer pixels
    slow = dt > 0.034 ? slow + dt : Math.max(0, slow - dt * 0.5);
    if (slow > 2.5 && dprStep < 2) {
      dprStep++; slow = 0;
      renderer.setPixelRatio([1.25, 1, 0.8][dprStep]);
      resize();
    }
  };
  renderer.setAnimationLoop(frame);
  renderer.shadowMap.needsUpdate = true;

  /** Where a world point lands on screen, in CSS pixels, and whether it's in front of the camera. */
  function project(p: THREE.Vector3) {
    const v = p.clone().project(camera);
    return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, visible: v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 };
  }

  return {
    renderer, scene, camera, room, fx, rig, shot, cloud, cogito, vat, chain, project,
    onFrame: (f: (t: number) => void) => listeners.push(f),
    pause(p: boolean) { renderer.setAnimationLoop(p ? null : frame); if (!p) { clock.getDelta(); renderer.shadowMap.needsUpdate = true; } },
    snapshot: () => new Promise<string>((r) => snaps.push(r)),
  };
}

// ---------------------------------------------------------------------- cloud: the room turned to light dust

function makeCloud(room: Room) {
  const meshes: THREE.Mesh[] = [];
  room.arch.updateMatrixWorld(true);
  room.arch.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !room.cutaway.includes(m)) meshes.push(m); });
  const N = 42000;
  const areas = meshes.map((m) => { const g = m.geometry; g.computeBoundingBox(); const s = new THREE.Vector3(); g.boundingBox!.getSize(s); return Math.max(0.02, s.x * s.y + s.y * s.z + s.x * s.z); });
  const total = areas.reduce((a, b) => a + b, 0);
  const pos = new Float32Array(N * 3), rnd = new Float32Array(N), col = new Float32Array(N * 3);
  const p = new THREE.Vector3(), c = new THREE.Color();
  let k = 0;
  meshes.forEach((m, i) => {
    const n = i === meshes.length - 1 ? N - k : Math.round((areas[i] / total) * N);
    const sampler = new MeshSurfaceSampler(m).build();
    for (let j = 0; j < n && k < N; j++, k++) {
      sampler.sample(p); p.applyMatrix4(m.matrixWorld);
      pos.set([p.x, p.y, p.z], k * 3); rnd[k] = Math.random();
      c.setHSL(0.08 + Math.random() * 0.04, 0.35, 0.55 + Math.random() * 0.35); col.set([c.r, c.g, c.b], k * 3);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aRnd", new THREE.BufferAttribute(rnd, 1));
  g.setAttribute("aCol", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uShow: { value: 0 }, uScatter: { value: 0 }, uCollapse: { value: 0 }, uCenter: { value: new THREE.Vector3(0.6, 1.05, -0.3) }, uPx: { value: Math.min(devicePixelRatio, 2) } },
    vertexShader: `attribute float aRnd; attribute vec3 aCol; uniform float uTime, uShow, uScatter, uCollapse, uPx; uniform vec3 uCenter; varying vec3 vCol; varying float vA;
      ${NOISE}
      void main(){
        vec3 p = position;
        vec3 n = vec3(vnoise(p * 1.3 + uTime * 0.1), vnoise(p * 1.3 + 11.0 + uTime * 0.1), vnoise(p * 1.3 + 23.0 + uTime * 0.1)) - 0.5;
        p += n * uScatter * (0.6 + aRnd);
        p.y += uScatter * aRnd * 0.25 * sin(uTime * 0.5 + aRnd * 6.28);
        // spiral in to one point, the slow ones last
        float k = clamp(uCollapse * 1.7 - aRnd * 0.7, 0.0, 1.0);
        float e = k * k * k;
        vec3 d = p - uCenter; float ang = e * 9.0 * (0.5 + aRnd);
        d.xz = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * d.xz;
        p = uCenter + d * (1.0 - e);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = (1.2 + aRnd * 1.6) * uPx * (1.0 + e * 2.0) / -mv.z * 3.0;
        vCol = mix(aCol, vec3(1.0, 0.8, 0.55), e); vA = uShow * (0.35 + 0.65 * aRnd) * (1.0 - smoothstep(0.92, 1.0, k));
      }`,
    fragmentShader: `varying vec3 vCol; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA; gl_FragColor = vec4(vCol * a * 1.6, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false; points.visible = false;
  return { points, u: mat.uniforms, update(t: number) { mat.uniforms.uTime.value = t; } };
}

// ---------------------------------------------------------------------- the one light that's left

function makeCogito() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAmount: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.0,0.0,0.0,1.0); mv.xy += position.xy * 1.6; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime, uAmount; varying vec2 vUv;
      void main(){
        vec2 p = vUv - 0.5; float r = length(p);
        float pulse = 0.85 + 0.15 * sin(uTime * 1.7) + 0.05 * sin(uTime * 5.3);
        float core = 0.0009 / (r * r + 0.00012) * pulse;
        float halo = exp(-r * 9.0) * 0.35;
        float rays = pow(abs(cos(atan(p.y, p.x) * 6.0 + uTime * 0.15)), 30.0) * exp(-r * 7.0) * 0.25;
        vec3 c = vec3(1.0, 0.8, 0.55) * (core + rays) + vec3(1.0, 0.5, 0.2) * halo;
        float a = clamp(core + halo + rays, 0.0, 1.0) * uAmount;
        gl_FragColor = vec4(c * uAmount, a);
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  m.position.set(0.6, 1.05, -0.3);
  m.renderOrder = 10;
  m.frustumCulled = false;
  return m;
}

// ---------------------------------------------------------------------- the vat: the room in a tank

function makeVat() {
  const group = new THREE.Group();
  const C = new THREE.Vector3(0.2, 0, 0.7);
  const R = 4.3, H = 4.4;
  group.position.copy(C);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 96, 1, true), new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAmount: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime, uAmount; varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main(){
        float f = pow(1.0 - abs(dot(normalize(vN), vV)), 3.0);
        float streak = smoothstep(0.985, 1.0, sin(vW.x * 1.3 + vW.z * 0.7) * 0.5 + 0.5) * 0.5;
        float level = smoothstep(${(H - 0.25).toFixed(2)}, ${(H - 0.3).toFixed(2)}, vW.y + 0.02 * sin(vW.x * 3.0 + uTime));
        vec3 c = vec3(0.25, 0.75, 0.9) * (f * 1.4 + streak) + vec3(0.02, 0.09, 0.11) * level;
        float a = clamp(f * 0.9 + streak + 0.05 * level, 0.0, 1.0) * uAmount;
        gl_FragColor = vec4(c * uAmount, a);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }));
  glass.position.y = H / 2 - 0.15;
  group.add(glass);
  const metal = new THREE.MeshStandardMaterial({ color: 0x1b1f22, metalness: 0.85, roughness: 0.35 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.25, R + 0.4, 0.5, 96), metal);
  base.position.y = -0.42; group.add(base);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R + 0.05, 0.08, 12, 128), metal);
  rim.rotation.x = Math.PI / 2; rim.position.y = H - 0.15; group.add(rim);
  // cables rising out of the tank into the dark
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x0e1113, metalness: 0.4, roughness: 0.5, emissive: 0x05202a, emissiveIntensity: 0.6 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    const p0 = new THREE.Vector3(Math.cos(a) * 1.2, 2.6, Math.sin(a) * 1.2);
    const curve = new THREE.CatmullRomCurve3([p0, new THREE.Vector3(Math.cos(a) * 1.6, 4.6, Math.sin(a) * 1.6), new THREE.Vector3(Math.cos(a) * 2.6, 7.5, Math.sin(a) * 2.2), new THREE.Vector3(Math.cos(a) * 3.5, 12, Math.sin(a) * 3.0)]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, 0.045 + (i % 3) * 0.02, 8), cableMat);
    group.add(tube);
  }
  // bubbles
  const N = 500;
  const pos = new Float32Array(N * 3), sp = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (R - 0.2); pos.set([Math.cos(a) * r, Math.random() * H, Math.sin(a) * r], i * 3); sp[i] = 0.2 + Math.random() * 0.6; }
  const bg = new THREE.BufferGeometry(); bg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const bm = new THREE.PointsMaterial({ color: 0x9fe8ff, size: 0.05, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const bubbles = new THREE.Points(bg, bm); group.add(bubbles);
  const light = new THREE.PointLight(0x5fd8ff, 0, 30, 1.2); light.position.set(0, 6, 3); group.add(light);
  const api = {
    group, amount: { value: 0 },
    update(t: number, dt: number) {
      if (!group.visible) return;
      (glass.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      (glass.material as THREE.ShaderMaterial).uniforms.uAmount.value = api.amount.value;
      bm.opacity = 0.6 * api.amount.value;
      light.intensity = 40 * api.amount.value;
      for (let i = 0; i < N; i++) { pos[i * 3 + 1] += sp[i] * dt; pos[i * 3] += Math.sin(t * 2 + i) * 0.002; if (pos[i * 3 + 1] > H - 0.3) pos[i * 3 + 1] = 0; }
      bg.attributes.position.needsUpdate = true;
    },
  };
  return api;
}

// ---------------------------------------------------------------------- the chain of reasons, written in the air

function makeChain(scene: THREE.Scene) {
  const group = new THREE.Group();
  scene.add(group);
  const items: Text[] = [];
  const line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xe48a4c, transparent: true, opacity: 0.6 }));
  group.add(line);
  const anchor = new THREE.Vector3(-0.3, 1.18, -0.6);   // where the newest reason appears

  function face(camera: THREE.Camera, portrait = false) {
    group.position.copy(anchor);
    group.quaternion.copy(camera.quaternion);
    group.scale.setScalar(portrait ? 0.55 : 1);
    if (portrait) group.position.add(new THREE.Vector3(-0.35, 0.25, 0).applyQuaternion(camera.quaternion));
  }

  function relink() {
    const pts = items.filter((t) => t.visible).map((t) => new THREE.Vector3(-0.04, t.position.y - 0.035, t.position.z));
    line.geometry.dispose();
    line.geometry = new THREE.BufferGeometry().setFromPoints(pts.length > 1 ? pts : [new THREE.Vector3(), new THREE.Vector3()]);
  }

  function add(text: string, root = false) {
    const t = new Text();
    t.text = text; t.font = serifItalic; t.fontSize = root ? 0.085 : 0.062;
    t.color = root ? 0xf3e7d2 : 0xd8c9b2; t.anchorX = "left"; t.anchorY = "top"; t.maxWidth = 1.5;
    t.fillOpacity = 0;
    t.sync();
    // older reasons step down and back, so the chain reads as a sinking ladder
    items.forEach((o, i) => gsap.to(o.position, { y: -0.13 * (items.length - i), z: -0.05 * (items.length - i), duration: 1.1, ease: "power3.out", onUpdate: relink }));
    items.forEach((o, i) => gsap.to(o, { fillOpacity: Math.max(0.22, 1 - (items.length - i) * 0.17), duration: 1.1 }));
    t.position.set(0, 0.05, 0.1);
    group.add(t); items.push(t);
    gsap.to(t.position, { y: 0, z: 0, duration: 1.2, ease: "power3.out", onUpdate: relink });
    gsap.to(t, { fillOpacity: 1, duration: 1.0 });
    return t;
  }

  function clear() { items.splice(0).forEach((t) => { group.remove(t); t.dispose(); }); relink(); }

  /** The endings, acted out. */
  function regress(camera: THREE.Camera) {
    const ghosts: Text[] = [];
    for (let i = 0; i < 28; i++) {
      const t = new Text();
      t.text = "and how do you know that?"; t.font = serifItalic; t.fontSize = 0.07; t.color = 0xe9d8bf; t.anchorX = "center"; t.anchorY = "middle";
      t.fillOpacity = Math.max(0.1, 0.8 - i * 0.025);
      t.position.set(Math.sin(i * 1.7) * 0.35, Math.cos(i * 1.3) * 0.22 - 0.2, -0.6 - i * 0.55);
      t.sync(); group.add(t); ghosts.push(t);
    }
    void camera;
    return ghosts;
  }
  function circle() {
    const n = items.length;
    items.forEach((t, i) => {
      const a = (i / n) * Math.PI * 2;
      gsap.to(t.position, { x: Math.cos(a) * 0.55 - 0.2, y: Math.sin(a) * 0.4 - 0.25, z: 0, duration: 1.6, ease: "power3.inOut", onUpdate: relink });
      gsap.to(t, { fillOpacity: 0.9, duration: 1 });
    });
    gsap.to(group.rotation, { z: group.rotation.z - Math.PI * 2, duration: 14, ease: "none", repeat: -1 });
  }
  function stop() {
    items.forEach((t, i) => gsap.to(t.position, { y: -1.05 + (items.length - i) * 0.0, x: (i % 2) * 0.12, duration: 1.2 + i * 0.12, ease: "bounce.out", onUpdate: relink }));
  }
  function reset() { gsap.killTweensOf(group.rotation); group.rotation.set(0, 0, 0); clear(); group.children.slice().forEach((c) => { if (c !== line) { group.remove(c); (c as Text).dispose?.(); } }); }

  return { group, add, clear, face, regress, circle, stop, reset };
}
