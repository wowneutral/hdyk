// The stage: renderer, the camera rig, and the set pieces each chapter needs on top of the room.

import * as THREE from "three";
import gsap from "gsap";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { Text } from "troika-three-text";
import labelFont from "@fontsource/jost/files/jost-latin-400-normal.woff?url";
import { FIRE_AT, lamps, NOISE } from "./light";
import { makeMotes, type Glow } from "./air";
import { buildRoom, type Room } from "./room";
import { buildFx } from "./fx";
import { pace } from "./pace";
import { buildVat } from "./vat";
import { album } from "./pictures";
import { doze, free, handOver, small } from "./tidy";

export type Shot = { pos: [number, number, number]; target: [number, number, number]; fov?: number; /** how open the lens is: what isn't being looked at goes soft */ blur?: number };

export const SHOTS = {
  window: { pos: [1.55, 1.55, 0.6], target: [2.0, 1.95, -3.2], fov: 38 },
  home: { pos: [2.55, 1.45, 2.9], target: [-0.15, 0.85, -1.0], fov: 44 },
  pick: { pos: [2.75, 1.6, 3.05], target: [0.15, 0.95, -0.9], fov: 48 },
  fire: { pos: [0.35, 0.95, 0.75], target: [-0.95, 0.5, -1.6], fov: 40, blur: 2.2 },
  chain: { pos: [0.9, 1.15, 1.7], target: [-0.55, 0.85, -1.2], fov: 44 },
  paper: { pos: [2.02, 1.32, 0.12], target: [1.64, 0.74, -0.62], fov: 36, blur: 2.6 },
  chair: { pos: [2.1, 1.35, 1.6], target: [0.6, 0.6, -0.6], fov: 40 },
  moon: { pos: [1.5, 1.45, 0.3], target: [2.0, 2.0, -3.4], fov: 36, blur: 2.4 },
  clock: { pos: [1.665, 1.02, -0.545], target: [1.752, 0.715, -0.85], fov: 29, blur: 3.4 },
  gclock: { pos: [-0.9, 1.7, 0.2], target: [-2.4, 1.75, -1.45], fov: 34 },
  dream: { pos: [2.5, 1.45, 2.5], target: [0.85, 1.05, -1.2], fov: 46 },
  demon: { pos: [2.4, 1.5, 2.7], target: [-0.1, 0.95, -1.0], fov: 48 },
  void: { pos: [2.4, 1.5, 2.7], target: [0.6, 1.05, -0.3], fov: 48 },
  vat: { pos: [41.68, 1.5, 2.42], target: [39.74, 1.0, -0.05], fov: 36 },
  vatClose: { pos: [41.12, 1.25, 1.28], target: [40.08, 1.0, 0.02], fov: 34, blur: 1.6 },
  vatHolo: { pos: [39.90, 1.14, 1.36], target: [39.32, 1.04, -0.1], fov: 30, blur: 2.4 },
  vatBrain: { pos: [40.555, 1.06, 0.515], target: [40.385, 0.998, 0.08], fov: 30, blur: 3.2 },
  vatBrainTall: { pos: [40.68, 1.09, 0.80], target: [40.38, 0.995, 0.08], fov: 30, blur: 2.6 },
  // on a tall screen the words are underneath, not beside, so the jar goes in the middle
  vatTall: { pos: [41.62, 1.5, 2.8], target: [40.14, 1.0, 0.0], fov: 36 },
  vatCloseTall: { pos: [40.98, 1.2, 1.4], target: [40.37, 0.99, 0.08], fov: 32, blur: 1.6 },
} satisfies Record<string, Shot>;

export async function buildStage(canvas: HTMLCanvasElement, onProgress: (p: number) => void) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false, depth: true });
  const DPR = Math.min(devicePixelRatio, 2); renderer.setPixelRatio(DPR);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020203);
  const camera = new THREE.PerspectiveCamera(44, 1, 0.05, 60);

  const manager = new THREE.LoadingManager();
  manager.onProgress = (_u, loaded, total) => onProgress(loaded / total);
  const book = album("room", manager), room = await buildRoom(scene, manager, book);
  // what shiny things reflect: the study itself, photographed from its middle by night and by day (rendered in Blender), and for the lab a real workshop
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = async (n: string) => { const t = await new HDRLoader(manager).loadAsync(`${import.meta.env.BASE_URL}hdri/${n}.hdr`); const e = pmrem.fromEquirectangular(t).texture; t.dispose(); return e; };
  const [envNight, envDay, envLab] = await Promise.all([env("study_night"), env("study_day"), env("lab")]);
  scene.environment = envNight;
  const labScene = new THREE.Scene(); labScene.background = new THREE.Color(0x010304); labScene.environment = envLab; 
  let inLab = false;
  const fx = buildFx(renderer, scene, camera);
  /** Put the study in its waking or its dreaming state, just before it is drawn. */
  const setState = (dream: boolean) => { room.setDream(dream); const day = dream || room.wx.day > 0.5; scene.environment = day ? envDay : envNight; lamps.uEnvK.value = day ? 1 : 0.06 + 0.94 * room.state.fire; };
  fx.split.setState = (d) => { if (!inLab) setState(d); };

  // ------------------------------------------------------------ camera rig: shots, a hand-held drift, the pointer
  const rig = { pos: new THREE.Vector3(...SHOTS.window.pos), target: new THREE.Vector3(...SHOTS.window.target), fov: SHOTS.window.fov, shake: 1, offset: 1, blur: 0 };
  const pointer = new THREE.Vector2(), pointerS = new THREE.Vector2();
  window.addEventListener("pointermove", (e) => pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  function shot(s: Shot, dur = 2.4, ease = "power3.inOut") {
    const d = reduce.matches ? 0.01 : dur;
    gsap.to(rig.pos, { x: s.pos[0], y: s.pos[1], z: s.pos[2], duration: d, ease, overwrite: true });
    gsap.to(rig.target, { x: s.target[0], y: s.target[1], z: s.target[2], duration: d, ease, overwrite: true });
    return gsap.to(rig, { fov: s.fov ?? 44, blur: s.blur ?? 0, duration: d, ease, overwrite: "auto" });
  }

  // ------------------------------------------------------------ the room as dust: for the last doubt
  const cloud = makeCloud(room);
  scene.add(cloud.points);
  const cogito = makeCogito();
  scene.add(cogito);

  // ------------------------------------------------------------ the vat
  const vat = await buildVat(labScene, manager, book); book.close();

  // ------------------------------------------------------------ reasons written into the air
  const chain = makeChain(scene);

  // ------------------------------------------------------------ size, loop, performance
  let w = 1, h = 1, asleep = false;
  function resize() {
    w = canvas.clientWidth; h = canvas.clientHeight; camera.aspect = w / h; if (asleep) return;
    renderer.setSize(w, h, false);
    fx.setSize(w, h);
  }
  const watch = new ResizeObserver(resize); watch.observe(canvas);
  resize();

  // ------------------------------------------------------------ the air: what the fire, the candles and the jar do to the dust and smoke
  const DUSK = [new THREE.Vector4(1.41, 1.14, -0.68, 0.62), new THREE.Vector4(-2.17, 0.865, -0.8, 0.24), new THREE.Vector4(-1.75, 1.53, -1.55, 0.07), new THREE.Vector4(-0.7, 1.53, -1.475, 0.07)];
  const glowR: Glow[] = [{ at: FIRE_AT.clone().add(new THREE.Vector3(0, 0.12, 0.12)), color: new THREE.Color(), wide: 0.42 }, ...DUSK.map((c) => ({ at: new THREE.Vector3(c.x, c.y + 0.03, c.z), color: new THREE.Color(), wide: 0.075 }))];
  const glowL: Glow[] = [{ at: new THREE.Vector3(40.42, 1.0, 0.08), color: new THREE.Color(), wide: 0.17 }, { at: new THREE.Vector3(39.42, 1.05, 0.25), color: new THREE.Color(), wide: 0.24 }, { at: new THREE.Vector3(39.75, 1.64, -0.42), color: new THREE.Color(1.0, 0.5, 0.16).multiplyScalar(0.42), wide: 0.42 }];
  const motesR = makeMotes(70, 2.2), motesL = makeMotes(70, 2.0); scene.add(motesR.mesh); labScene.add(motesL.mesh); motesL.u.uC.value.setRGB(0.35, 0.75, 0.8);

  const clock = new THREE.Clock();
  const keepRatio = () => renderer.getPixelRatio(), keep = pace(DPR, (r) => { renderer.setPixelRatio(r); resize(); });
  const snaps: ((s: string) => void)[] = [];
  const tmp = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  const listeners: ((t: number) => void)[] = [];

  const frame = () => {
    const real = clock.getDelta(), dt = Math.min(real, 0.05); keep.frame(real);
    const t = clock.elapsedTime;
    room.update(t, dt, inLab ? vat.roomCam : camera);
    cloud.update(t);
    if (inLab) { vat.update(t, dt); if (vat.amount.value > 0.001) { setState(false); vat.renderRoom(renderer, scene); const d = room.wx.day * (1 - 0.6 * room.wx.rain), f = room.state.fire * (1 - d); vat.seen.setRGB(0.05 + 0.95 * f + 1.1 * d, 0.06 + 0.60 * f + 1.15 * d, 0.12 + 0.30 * f + 1.25 * d); } }
    fx.update();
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
    const A = fx.air, plain = lamps.uPlain.value; A.t = t;
    if (inLab) { const j = vat.lamps.uCandC.value; glowL[0].color.copy(j).multiplyScalar(0.44); const s = vat.lamps.uMoonC.value, m = Math.max(s.r, s.g, s.b, 0.001); glowL[1].color.copy(s).multiplyScalar((0.30 * Math.min(m, 1.4)) / m); A.lights = glowL; A.u.uDens.value = 0.0034; motesL.update(camera, t, h * keepRatio()); }
    else { glowR[0].color.copy(lamps.uFireC.value); for (let i = 0; i < 4; i++) glowR[i + 1].color.copy(lamps.uCandC.value).multiplyScalar(DUSK[i].w * 0.62); A.lights = glowR; A.u.uDens.value = 0.0050 * (1 - plain) * (1 - 0.4 * room.wx.day); motesR.u.uAmt.value = (0.15 + 0.85 * room.state.fire) * (1 - plain); motesR.update(camera, t, h * keepRatio()); }
    A.u.uSmoke.value = 0.9; camera.updateMatrixWorld(); fx.focus(camera.position.distanceTo(tmp), rig.blur); fx.shutter.look(real);
    fx.composer.render(dt);
    if (snaps.length) { const url = renderer.domElement.toDataURL("image/jpeg", 0.92); snaps.splice(0).forEach((f) => f(url)); }
  };
  renderer.setAnimationLoop(frame);

  /** Where a world point lands on screen, in CSS pixels, and whether it's in front of the camera. */
  function project(p: THREE.Vector3) {
    const v = p.clone().project(camera);
    return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, visible: v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 };
  }

  return {
    renderer, scene, camera, room, fx, rig, shot, cloud, cogito, vat, chain, project,
    /** Go to the lab, or come back to the study. */
    lab(on: boolean) { inLab = on; fx.split.look(on ? labScene : scene); keep.rest(); },
    onFrame: (f: (t: number) => void) => listeners.push(f),
    /**
     * Draw both places once, hidden things and every lens effect included, while the page is still on the loading
     * screen. Otherwise each shader compiles, and each picture is sent to the graphics card, the first time it comes
     * into view, and the camera stutters.
     */
    async warm() {
      const hidden: THREE.Object3D[] = [], culled: THREE.Object3D[] = [], both = [scene, labScene];
      both.forEach((sc) => sc.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } }));
      if (small) both.forEach(handOver);
      try { setState(false); for (const sc of both) await renderer.compileAsync(sc, camera); } catch { /* older drivers: they compile on first draw */ }
      fx.split.look(labScene); fx.warm(); fx.split.look(scene); fx.warm();
      hidden.forEach((o) => (o.visible = false)); culled.forEach((o) => (o.frustumCulled = true));
    },
    /** The story is finished with the study and the lab: give all of it back. */
    free() { renderer.setAnimationLoop(null); watch.disconnect(); free(scene); free(labScene); [envNight, envDay, envLab].forEach((e) => e.dispose()); vat.rt.dispose(); fx.composer.dispose(); renderer.dispose(); renderer.forceContextLoss(); },
    pause(p: boolean) { renderer.setAnimationLoop(p ? null : frame); if (p === asleep) return; asleep = p; if (p) doze(renderer, fx.composer); else { resize(); clock.getDelta(); keep.rest(); } },
    snapshot: () => new Promise<string>((r) => snaps.push(r)),
  };
}

// ---------------------------------------------------------------------- cloud: the room turned to light dust

function makeCloud(room: Room) {
  const meshes: THREE.Mesh[] = [];
  room.arch.updateMatrixWorld(true);
  room.arch.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !/underfloor|flue|ash|logs/.test(m.name)) meshes.push(m); });
  // the bigger the surface the more points it gets, but far from in proportion, or the walls would take them all
  const N = innerWidth < 800 ? 80000 : 170000, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), tint = new THREE.Color();
  const parts = meshes.map((m) => {
    const P = m.geometry.attributes.position, I = m.geometry.index!, sum = new Float32Array(I.count / 3); let s = 0;
    for (let i = 0; i < I.count; i += 3) { a.fromBufferAttribute(P, I.getX(i)); b.fromBufferAttribute(P, I.getX(i + 1)).sub(a); c.fromBufferAttribute(P, I.getX(i + 2)).sub(a); s += b.cross(c).length(); sum[i / 3] = s; }
    const k = m.matrixWorld.getMaxScaleOnAxis(); return { m, P, I, sum, s, light: m.geometry.attributes._bare, share: Math.pow(s * k * k, 0.62) };
  });
  const total = parts.reduce((q, p) => q + p.share, 0);
  const pos = new Float32Array(N * 3), rnd = new Float32Array(N), col = new Float32Array(N * 3);
  let k = 0;
  parts.forEach(({ m, P, I, sum, s, light, share }, i) => {
    const T = sum.length, n = i === parts.length - 1 ? N - k : Math.min(N - k, Math.round((share / total) * N));
    for (let j = 0; j < n; j++, k++) {
      // half of them fall anywhere; the other half pick a triangle, and triangles are small where there is something carved
      let t = Math.floor(Math.random() * T);
      if (j % 2) { const r = Math.random() * s; let lo = 0, hi = T - 1; while (lo < hi) { const q = (lo + hi) >> 1; if (sum[q] < r) lo = q + 1; else hi = q; } t = lo; }
      let u = Math.random(), v = Math.random(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const x = I.getX(t * 3), y = I.getX(t * 3 + 1), z = I.getX(t * 3 + 2);
      a.fromBufferAttribute(P, x).multiplyScalar(1 - u - v).addScaledVector(b.fromBufferAttribute(P, y), u).addScaledVector(c.fromBufferAttribute(P, z), v).applyMatrix4(m.matrixWorld);
      pos.set([a.x, a.y, a.z], k * 3); rnd[k] = Math.random();
      const lit = light ? light.getY(x) : 0.1;                       // how much moonlight fell there
      tint.setHSL(0.08 + Math.random() * 0.04, 0.35, 0.55 + Math.random() * 0.35).multiplyScalar(0.55 + 3.2 * lit); col.set([tint.r, tint.g, tint.b], k * 3);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aRnd", new THREE.BufferAttribute(rnd, 1));
  g.setAttribute("aCol", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uShow: { value: 0 }, uScatter: { value: 0 }, uCollapse: { value: 0 }, uCenter: { value: new THREE.Vector3(0.6, 1.05, -0.3) }, uPx: { value: Math.min(devicePixelRatio, 2) * (innerWidth < 800 ? 0.78 : 1) } },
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
        d.xz = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * d.xz; d.y *= 1.0 - 0.82 * smoothstep(0.0, 0.5, e);      // and flatten into a disc on the way
        p = uCenter + d * (1.0 - e);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        // as they crowd together each one gives less light, or a hundred thousand of them would be one white blot
        gl_PointSize = clamp((1.6 + aRnd * aRnd * 2.6) * uPx * (1.0 - 0.4 * e) / -mv.z * 3.0, 1.0, 4.5 * uPx);
        float ember = step(0.62, fract(aRnd * 17.3)) * smoothstep(0.05, 0.6, uScatter); vCol = mix(aCol, vec3(2.3, 0.62, 0.10) * (0.6 + 0.8 * vnoise(p * 3.0 + uTime * 1.5)), ember); vCol = mix(vCol, vec3(1.5, 0.62, 0.20), smoothstep(0.0, 0.5, e)); vA = uShow * (0.35 + 0.65 * aRnd) * mix(1.0, 0.26, smoothstep(0.02, 0.55, e)) * (1.0 - smoothstep(0.92, 1.0, k));
      }`,
    fragmentShader: `varying vec3 vCol; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA; gl_FragColor = vec4(vCol * a * 2.0, a); }`,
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
    t.text = text; t.font = labelFont; t.fontSize = root ? 0.085 : 0.062;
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
      t.text = "and how do you know that?"; t.font = labelFont; t.fontSize = 0.07; t.color = 0xe9d8bf; t.anchorX = "center"; t.anchorY = "middle";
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
