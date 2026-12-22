// The stage: renderer, the camera rig, and the set pieces each chapter needs on top of the room.

import * as THREE from "three";
import gsap from "gsap";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";
import { Text } from "troika-three-text";
import serifItalic from "@fontsource/im-fell-english/files/im-fell-english-latin-400-italic.woff?url";
import { buildRoom, NOISE, type Room } from "./room";
import { buildFx } from "./fx";
import { buildVat } from "./vat";

export type Shot = { pos: [number, number, number]; target: [number, number, number]; fov?: number };

export const SHOTS = {
  window: { pos: [1.55, 1.55, 0.6], target: [2.0, 1.95, -3.2], fov: 38 },
  home: { pos: [2.55, 1.45, 2.9], target: [-0.15, 0.85, -1.0], fov: 44 },
  pick: { pos: [2.75, 1.6, 3.05], target: [0.15, 0.95, -0.9], fov: 48 },
  fire: { pos: [0.35, 0.95, 0.75], target: [-0.95, 0.5, -1.6], fov: 40 },
  chain: { pos: [0.9, 1.15, 1.7], target: [-0.55, 0.85, -1.2], fov: 44 },
  paper: { pos: [2.02, 1.32, 0.12], target: [1.64, 0.74, -0.62], fov: 36 },
  chair: { pos: [2.1, 1.35, 1.6], target: [0.6, 0.6, -0.6], fov: 40 },
  moon: { pos: [1.5, 1.45, 0.3], target: [2.0, 2.0, -3.4], fov: 36 },
  clock: { pos: [1.83, 0.98, -0.58], target: [1.757, 0.715, -0.846], fov: 30 },
  gclock: { pos: [-0.9, 1.7, 0.2], target: [-2.4, 1.75, -1.45], fov: 34 },
  dream: { pos: [2.5, 1.45, 2.5], target: [0.85, 1.05, -1.2], fov: 46 },
  demon: { pos: [2.4, 1.5, 2.7], target: [-0.1, 0.95, -1.0], fov: 48 },
  void: { pos: [2.4, 1.5, 2.7], target: [0.6, 1.05, -0.3], fov: 48 },
  vat: { pos: [41.75, 1.5, 2.35], target: [40.05, 1.0, -0.05], fov: 36 },
  vatClose: { pos: [41.15, 1.25, 1.25], target: [40.25, 1.0, 0.02], fov: 34 },
  vatHolo: { pos: [39.92, 1.14, 1.32], target: [39.42, 1.04, -0.1], fov: 30 },
  vatBrain: { pos: [40.62, 1.1, 0.62], target: [40.38, 1.0, 0.08], fov: 30 },
} satisfies Record<string, Shot>;

export async function buildStage(canvas: HTMLCanvasElement, onProgress: (p: number) => void) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false, depth: true });
  const DPR = [Math.min(devicePixelRatio, 2), 1.6, 1.33, 1.1, 0.9].filter((d, i, a) => i === 0 || d < a[0]);
  renderer.setPixelRatio(DPR[0]);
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
  // real photographed light for reflections: a firelit lounge for the study, a workshop for the lab
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = async (n: string) => { const t = await new HDRLoader().loadAsync(`${import.meta.env.BASE_URL}hdri/${n}_1k.hdr`); const e = pmrem.fromEquirectangular(t).texture; t.dispose(); return e; };
  const [envRoom, envLab] = await Promise.all([env("fireplace"), env("abandoned_workshop_02")]);
  scene.environment = envRoom; scene.environmentIntensity = 0.28;
  const fx = buildFx(renderer, scene, camera);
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
  const vat = await buildVat(scene);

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
    fx.update();
    vat.renderRoom(renderer, scene, () => { room.setDream(false); scene.environment = envRoom; scene.environmentIntensity = 0.28; }, () => { scene.environment = envLab; scene.environmentIntensity = 0.32; });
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
    if (slow > 2.5 && dprStep < DPR.length - 1) {
      dprStep++; slow = 0;
      renderer.setPixelRatio(DPR[dprStep]);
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
    renderer, scene, camera, room, fx, rig, envRoom, envLab, shot, cloud, cogito, vat, chain, project,
    onFrame: (f: (t: number) => void) => listeners.push(f),
    /**
     * Compile every material in the scene, the hidden ones too, and every lens effect, while the page is still
     * on the opening. Otherwise each one compiles the first time it comes into view, and the camera stutters.
     */
    async warm() {
      const hidden: THREE.Object3D[] = [];
      scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
      try { await renderer.compileAsync(scene, camera); } catch { /* older drivers: they compile on first draw */ }
      hidden.forEach((o) => (o.visible = false));
      fx.warm();
    },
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
