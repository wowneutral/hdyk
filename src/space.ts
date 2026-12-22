// Outer space, as real as we can make it: the sky is NASA's Deep Star Map (Gaia, Hipparcos and Tycho data),
// and your reasons fly up into it and become a constellation. Points, thin lines and sprites only, so it stays fast.

import * as THREE from "three";
import gsap from "gsap";
import { BloomEffect, EffectComposer, EffectPass, FXAAEffect, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
import { GradeEffect } from "./fx";
import { Text } from "troika-three-text";
import labelFont from "@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-400-normal.woff?url";
import labelBold from "@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-700-normal.woff?url";

const BASE = import.meta.env.BASE_URL;

/** Colour of a star from its surface temperature, so the constellation's stars look like real ones. */
export function starColor(kelvin: number) {
  const t = kelvin / 100;
  let r: number, g: number, b: number;
  if (t <= 66) { r = 255; g = 99.47 * Math.log(t) - 161.12; b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04; }
  else { r = 329.7 * Math.pow(t - 60, -0.1332); g = 288.12 * Math.pow(t - 60, -0.0755); b = 255; }
  const c = (v: number) => Math.min(255, Math.max(0, v)) / 255;
  return new THREE.Color(c(r), c(g), c(b));
}
const TEMPS = [9800, 6200, 4300, 11500, 5600, 7400, 3600, 8600];

export type StarNode = { group: THREE.Group; text: Text; glow: THREE.Mesh; color: THREE.Color; pos: THREE.Vector3; dy?: number };

export function buildSpace(canvas: HTMLCanvasElement, onReady: () => void) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 8000);

  // ---------------------------------------------------------------- the sky: a real all-sky map
  const skyTex = new THREE.TextureLoader().load(`${BASE}tex/sky_8k.jpg`, () => onReady());
  skyTex.colorSpace = THREE.SRGBColorSpace;
  skyTex.anisotropy = 8;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 96, 48), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { tSky: { value: skyTex }, uExp: { value: 1.9 }, uDim: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D tSky; uniform float uExp, uDim; varying vec2 vUv;
      void main(){ vec3 c = texture2D(tSky, vec2(1.0 - vUv.x, vUv.y)).rgb; c *= uExp; gl_FragColor = vec4(c * uDim, 1.0); }`,
  }));
  sky.rotation.set(0.9, 3.25, 0.45);   // the bright core of the Milky Way across the frame
  scene.add(sky);

  // a sparse layer of near stars, so the sky has depth when the camera moves
  const stars = makeStars();
  scene.add(stars.points);

  // ---------------------------------------------------------------- the galaxy, for the long zoom out after "I think"
  const galaxy = makeGalaxy();
  scene.add(galaxy.points);
  // the one light left: you
  const you = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    uniforms: { uAmt: { value: 0 }, uTime: { value: 0 }, uScale: { value: 1 } },
    vertexShader: `uniform float uScale; varying vec2 vUv; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.0,0.0,0.0,1.0); float s = -mv.z * 0.9 * uScale; mv.xy += position.xy * s; gl_Position = projectionMatrix * mv; }`,
    // a real star seen through a lens: a white-hot point, a streaky warm corona, a wide soft halo,
    // two thin diffraction spikes, and the faint blue horizontal streak an anamorphic film lens throws
    fragmentShader: `uniform float uAmt, uTime; varying vec2 vUv;
      void main(){ vec2 p = vUv - 0.5; float r = length(p), a = atan(p.y, p.x);
        float flick = 0.94 + 0.04 * sin(uTime * 2.3) + 0.02 * sin(uTime * 5.7 + 1.0);
        float core = smoothstep(0.006, 0.0, r) * 4.0 + 0.00009 / (r * r + 0.000012) * flick;
        float st = 0.5 + 0.5 * sin(a * 29.0 + 2.0 * sin(a * 7.0 + uTime * 0.25));
        float corona = exp(-r * 22.0) * 0.5 * mix(0.55, 1.0, st * st) * flick;
        float halo = exp(-r * 6.0) * 0.09 + exp(-r * 2.2) * 0.025;
        float ca = cos(0.42), sa = sin(0.42); vec2 q = vec2(ca * p.x - sa * p.y, sa * p.x + ca * p.y);
        float spikes = (exp(-abs(q.y) * 1400.0) * exp(-abs(q.x) * 7.0) + exp(-abs(q.x) * 1400.0) * exp(-abs(q.y) * 7.0)) * 0.6;
        float ana = exp(-abs(p.y) * 380.0) * exp(-abs(p.x) * 2.6) * 0.32 + exp(-abs(p.y) * 60.0) * exp(-abs(p.x) * 5.0) * 0.05;
        vec3 c = vec3(1.0, 0.97, 0.92) * core + vec3(1.0, 0.74, 0.44) * corona + vec3(1.0, 0.6, 0.32) * halo
               + vec3(1.0, 0.9, 0.8) * spikes + vec3(0.45, 0.62, 1.0) * ana;
        float edge = smoothstep(0.5, 0.38, max(abs(p.x), abs(p.y)));
        c *= edge * uAmt; gl_FragColor = vec4(c, clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0)); }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  you.renderOrder = 20; you.frustumCulled = false;
  scene.add(you);

  // ---------------------------------------------------------------- the constellation
  const con = new THREE.Group();
  scene.add(con);
  const nodes: StarNode[] = [];
  const links: THREE.Mesh[] = [];
  const glowGeo = new THREE.PlaneGeometry(1, 1);
  const LINE = new THREE.Color(0.55, 0.68, 1.0);

  function glowMat(color: THREE.Color) {
    return new THREE.ShaderMaterial({
      uniforms: { uColor: { value: color }, uAmt: { value: 0 }, uSize: { value: 1 }, uTime: { value: 0 } },
      vertexShader: `uniform float uSize; varying vec2 vUv; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.0,0.0,0.0,1.0); mv.xy += position.xy * 2.4 * uSize; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uAmt, uTime; varying vec2 vUv;
        void main(){ vec2 p = vUv - 0.5; float r = length(p);
          float tw = 0.92 + 0.08 * sin(uTime * 3.1) * sin(uTime * 1.7 + 2.0);
          float core = 0.0007 / (r * r + 0.0004) * tw;
          // a faint four-point diffraction spike, like a telescope photo
          float spike = (exp(-abs(p.y) * 260.0) + exp(-abs(p.x) * 260.0)) * exp(-r * 9.0) * 0.55;
          float halo = exp(-r * 14.0) * 0.25;
          vec3 c = mix(uColor, vec3(1.0), clamp(core * 0.4, 0.0, 0.85)) * (core + spike + halo);
          float a = clamp(core + spike + halo, 0.0, 1.0) * uAmt;
          gl_FragColor = vec4(c * uAmt, a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
  }

  function label(s: string, size: number, bold = false) {
    const t = new Text();
    t.text = s; t.font = bold ? labelBold : labelFont; t.fontSize = size; t.color = 0xf4f7ff; t.anchorX = "left"; t.anchorY = "middle";
    t.maxWidth = 6; t.fillOpacity = 0; t.letterSpacing = 0.01;
    t.depthOffset = 0;
    t.sync();
    (t.material as THREE.Material).depthWrite = false;
    return t;
  }

  /** A new star with its words beside it. Hidden until `rise` or `ignite`. */
  function addNode(s: string, pos: THREE.Vector3, opts: { root?: boolean; temp?: number } = {}) {
    const color = starColor(opts.temp ?? TEMPS[nodes.length % TEMPS.length]);
    const group = new THREE.Group();
    group.position.copy(pos);
    const glow = new THREE.Mesh(glowGeo, glowMat(color.clone().multiplyScalar(1.6)));
    (glow.material as THREE.ShaderMaterial).uniforms.uSize.value = opts.root ? 1.5 : 1;
    glow.renderOrder = 2;
    group.add(glow);
    const text = label(s, opts.root ? 0.34 : 0.24, !!opts.root);
    text.position.set(0.22, 0, 0);
    group.add(text);
    con.add(group);
    const n = { group, text, glow, color, pos: pos.clone() };
    nodes.push(n);
    return n;
  }

  /** A thin pale line, like a planetarium's constellation lines, drawn from a to b. */
  function link(a: THREE.Vector3, b: THREE.Vector3, dur = 1.4, color = LINE) {
    const len = a.distanceTo(b);
    const g = new THREE.CylinderGeometry(0.006, 0.006, 1, 5, 1, true);
    g.translate(0, 0.5, 0);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(0.9), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.position.copy(a);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    m.scale.set(1, 0.0001, 1);
    con.add(m); links.push(m);
    gsap.to(m.scale, { y: len, duration: dur, ease: "power3.inOut" });
    return m;
  }

  // ---------------------------------------------------------------- the rise
  const trail = makeTrail();
  scene.add(trail.points);

  /** The words lift off the bottom of the screen, fly up through space and settle as a star. */
  function rise(n: StarNode, from?: StarNode, dur = 2.4) {
    const tl = gsap.timeline();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(camera.quaternion);
    const start = camera.position.clone().addScaledVector(fwd, 4).addScaledVector(down, 2.3);
    const end = n.pos.clone();
    const mid = start.clone().lerp(end, 0.55).addScaledVector(down, -1.6);
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    const p = { t: 0 };
    n.group.position.copy(start);
    tl.to(n.text, { fillOpacity: 1, duration: 0.4 }, 0);
    tl.to(p, { t: 1, duration: dur, ease: "power2.inOut", onUpdate: () => { curve.getPoint(p.t, n.group.position); trail.emit(n.group.position, n.color, 2); } }, 0);
    tl.to((n.glow.material as THREE.ShaderMaterial).uniforms.uAmt, { value: 1, duration: 0.9, ease: "power2.out" }, dur * 0.7);
    tl.add(() => { if (from) link(from.pos, n.pos); flare(n); }, dur * 0.92);
    return tl;
  }

  /** A star lights where it already is (for the four stars you pick from). */
  function ignite(n: StarNode, delay = 0) {
    gsap.to((n.glow.material as THREE.ShaderMaterial).uniforms.uAmt, { value: 1, duration: 1.6, delay, ease: "power2.out" });
    gsap.to(n.text, { fillOpacity: 0.9, duration: 1.2, delay: delay + 0.4 });
  }

  function flare(n: StarNode) {
    for (let i = 0; i < 40; i++) trail.emit(n.pos, n.color, 1, 0.9);
    const u = (n.glow.material as THREE.ShaderMaterial).uniforms.uSize;
    gsap.fromTo(u, { value: u.value * 2.2 }, { value: u.value, duration: 1.4, ease: "power3.out" });
  }

  function remove(n: StarNode) {
    gsap.to((n.glow.material as THREE.ShaderMaterial).uniforms.uAmt, { value: 0, duration: 0.8 });
    gsap.to(n.text, { fillOpacity: 0, duration: 0.6, onComplete: () => { con.remove(n.group); n.text.dispose(); } });
    const i = nodes.indexOf(n); if (i >= 0) nodes.splice(i, 1);
  }

  function clear() {
    nodes.splice(0).forEach((n) => { con.remove(n.group); n.text.dispose(); });
    links.splice(0).forEach((l) => con.remove(l));
    con.rotation.set(0, 0, 0);
  }

  // ---------------------------------------------------------------- camera rig: orbit a target, drift, follow the pointer a little
  const camUp = new THREE.Vector3(), tmpW = new THREE.Vector3(), tmpO = new THREE.Vector3();
  const rig = { target: new THREE.Vector3(0, 0, 0), dist: 12, yaw: 0.35, pitch: 0.12, drift: 1, fov: 50 };
  const pointer = new THREE.Vector2(), ps = new THREE.Vector2();
  addEventListener("pointermove", (e) => pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  // ---------------------------------------------------------------- post: bloom on the bright stars only, a whisper of grain
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new BloomEffect({ luminanceThreshold: 0.75, luminanceSmoothing: 0.2, intensity: 1.1, mipmapBlur: true, radius: 0.7, resolutionScale: 0.5 });
  composer.addPass(new EffectPass(camera, bloom, new VignetteEffect({ offset: 0.35, darkness: 0.55 }), new ToneMappingEffect({ mode: ToneMappingMode.AGX }), new GradeEffect(new THREE.Vector3(-0.015, 0.0, 0.03), new THREE.Vector3(0.02, 0.01, -0.01)), new FXAAEffect()));

  let w = 1, h = 1;
  function resize() { w = canvas.clientWidth; h = canvas.clientHeight; renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h; }
  new ResizeObserver(resize).observe(canvas); resize();

  const clock = new THREE.Timer();
  const listeners: ((t: number, dt: number) => void)[] = [];
  let running = true;
  const loop = (now: number) => {
    clock.update(now);
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.getElapsed();
    stars.update(t);
    galaxy.update(t); (you.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
    trail.update(dt);
    ps.lerp(reduce.matches ? new THREE.Vector2() : pointer, 0.04);
    if (!reduce.matches) rig.yaw += dt * 0.012 * rig.drift;
    const yaw = rig.yaw + ps.x * 0.08, pitch = rig.pitch + ps.y * 0.04;
    camera.position.set(
      rig.target.x + Math.sin(yaw) * Math.cos(pitch) * rig.dist,
      rig.target.y + Math.sin(pitch) * rig.dist,
      rig.target.z + Math.cos(yaw) * Math.cos(pitch) * rig.dist,
    );
    // shift the picture beside the text (desktop) or above it (phone), without changing the zoom
    const portrait = camera.aspect < 0.8;
    const ox = portrait ? 0 : 0.12, oy = portrait ? 0.16 : 0;
    const base = rig.fov * (portrait ? 1.3 : 1);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(base) / 2) / (1 + 2 * oy)));
    camera.setViewOffset(w * (1 + 2 * ox), h * (1 + 2 * oy), 0, 2 * oy * h, w, h);
    camera.updateProjectionMatrix();
    camera.lookAt(rig.target);
    // labels keep a readable size on screen however far back the camera pulls
    const k = Math.max(1, rig.dist / 12) * (camera.aspect < 0.8 ? 0.5 : 1);
    // stars that land on the same patch of sky would print their words on top of each other. Measure each
    // label on screen, go down the screen from the top, and push any label that would cover one already
    // placed down beneath it. Labels ease to their new place and ease back when the stars part.
    camUp.setFromMatrixColumn(camera.matrixWorld, 1);
    const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const items: { i: number; x: number; y: number; w: number; h: number; wpp: number }[] = [];
    nodes.forEach((n, i) => {
      n.group.getWorldPosition(tmpW);
      const p = project(tmpW); if (!p.visible) return;
      const wpp = (2 * camera.position.distanceTo(tmpW) * tanH) / h;        // world units per screen pixel there
      const bb = (n.text as unknown as { textRenderInfo?: { blockBounds: number[] } }).textRenderInfo?.blockBounds;
      const wpx = bb ? ((bb[2] - bb[0]) * k) / wpp : 220, hpx = bb ? ((bb[3] - bb[1]) * k) / wpp : 18;
      items.push({ i, x: p.x + (0.22 * k) / wpp, y: p.y, w: wpx + 10, h: Math.max(12, hpx) + 6, wpp });
    });
    items.sort((a, b) => a.y - b.y);
    const placed: typeof items = [], push = nodes.map(() => 0);
    for (const it of items) {
      let y = it.y;
      for (let guard = 0, moved = true; moved && guard < 12; guard++) {
        moved = false;
        for (const q of placed) if (it.x < q.x + q.w && q.x < it.x + it.w && Math.abs(y - q.y) < (it.h + q.h) / 2 - 0.5) { y = q.y + (it.h + q.h) / 2; moved = true; }
      }
      placed.push({ ...it, y });
      push[it.i] = (y - it.y) * it.wpp;
    }
    nodes.forEach((n, i) => {
      (n.glow.material as THREE.ShaderMaterial).uniforms.uTime.value = t + n.pos.x;
      n.text.quaternion.copy(camera.quaternion); n.text.scale.setScalar(k);
      n.dy = (n.dy ?? 0) + (push[i] - (n.dy ?? 0)) * Math.min(1, dt * 6);
      // the label's offset, along the screen's down direction, written in the star's own space
      n.group.getWorldPosition(tmpW);
      tmpO.copy(tmpW).addScaledVector(camUp, -n.dy);
      n.group.worldToLocal(tmpO);
      n.text.position.set(0.22 * k + tmpO.x, tmpO.y, tmpO.z);
    });
    listeners.forEach((f) => f(t, dt));
    composer.render(dt);
  };
  renderer.setAnimationLoop(loop);

  function project(p: THREE.Vector3) {
    const v = p.clone().project(camera);
    return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, visible: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 };
  }

  return {
    renderer, scene, camera, rig, con, nodes, links, sky, stars, addNode, galaxy, you, starsDim: stars.dim, skyDim: (sky.material as THREE.ShaderMaterial).uniforms.uDim, link, rise, ignite, flare, remove, clear, trail, project,
    onFrame: (f: (t: number, dt: number) => void) => listeners.push(f),
    pause(p: boolean) { if (p === !running) return; running = !p; renderer.setAnimationLoop(p ? null : loop); },
    snapshot() { composer.render(0); return renderer.domElement.toDataURL("image/jpeg", 0.92); },
  };
}

// ---------------------------------------------------------------- near stars: real star colours, mostly faint

function makeStars() {
  const N = 2600;
  const pos = new Float32Array(N * 3), seed = new Float32Array(N), size = new Float32Array(N), col = new Float32Array(N * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < N; i++) {
    v.randomDirection().multiplyScalar(30 + Math.random() * 120);
    pos.set([v.x, v.y, v.z], i * 3); seed[i] = Math.random();
    size[i] = 0.5 + Math.pow(Math.random(), 9) * 3.5;
    const c = starColor(3200 + Math.pow(Math.random(), 1.6) * 9000); col.set([c.r, c.g, c.b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  g.setAttribute("aCol", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPx: { value: Math.min(devicePixelRatio, 1.5) }, uDim: { value: 1 } },
    vertexShader: `attribute float aSeed, aSize; attribute vec3 aCol; uniform float uTime, uPx; varying float vA; varying vec3 vC;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        vA = (0.75 + 0.25 * sin(uTime * (1.0 + aSeed * 3.0) + aSeed * 40.0)) * min(1.0, aSize * 0.7); vC = aCol;
        gl_PointSize = max(1.0, aSize * uPx * 1.4); }`,
    fragmentShader: `uniform float uDim; varying float vA; varying vec3 vC;
      void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.1, d) * vA * uDim; gl_FragColor = vec4(vC * a, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(g, mat);
  return { points, dim: mat.uniforms.uDim, update(t: number) { mat.uniforms.uTime.value = t; } };
}

// ---------------------------------------------------------------- sparks behind rising words

function makeTrail() {
  const N = 1600;
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N), col = new Float32Array(N * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aLife", new THREE.BufferAttribute(life, 1));
  g.setAttribute("aCol", new THREE.BufferAttribute(col, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uPx: { value: Math.min(devicePixelRatio, 1.5) } },
    vertexShader: `attribute float aLife; attribute vec3 aCol; uniform float uPx; varying float vL; varying vec3 vC;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; vL = aLife; vC = aCol;
        gl_PointSize = (1.2 + 3.0 * aLife) * uPx * (5.0 / -mv.z); }`,
    fragmentShader: `varying float vL; varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vL * vL; gl_FragColor = vec4(vC * a * 1.4, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  let k = 0, active = 0;
  const d = new THREE.Vector3();
  return {
    points,
    emit(p: THREE.Vector3, c: THREE.Color, n = 1, speed = 0.12) {
      for (let i = 0; i < n; i++) {
        const j = k++ % N;
        pos.set([p.x + (Math.random() - 0.5) * 0.08, p.y + (Math.random() - 0.5) * 0.08, p.z + (Math.random() - 0.5) * 0.08], j * 3);
        d.randomDirection().multiplyScalar(speed * (0.3 + Math.random()));
        vel.set([d.x, d.y, d.z], j * 3); life[j] = 1; col.set([c.r, c.g, c.b], j * 3);
      }
      active = 120;
    },
    update(dt: number) {
      if (active <= 0) return;            // nothing in flight: skip the work
      active--;
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) continue;
        life[i] = Math.max(0, life[i] - dt * 0.8);
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      }
      g.attributes.position.needsUpdate = true; g.attributes.aLife.needsUpdate = true; g.attributes.aCol.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------- a spiral galaxy: you live two thirds of the way out
// Two layers. The light of a hundred billion stars too far apart to see one by one is a shader on a flat disc:
// a barred core, two main arms and two fainter ones wound on a logarithmic spiral, clumped with noise, dark
// dust lanes along the inside edge of each arm, blue young stars in the arms and pink glowing gas clouds.
// Over it, points for the nearer stars, faint, so it sparkles without looking like grains of sand.

const GAL_NOISE = /* glsl */ `
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h12(i), h12(i + vec2(1, 0)), f.x), mix(h12(i + vec2(0, 1)), h12(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= 0.5; } return s; }
`;

function makeGalaxy() {
  const N = 60000, R = 900, CENTER = new THREE.Vector3(-560, -40, -120);
  const group = new THREE.Group();
  const amt = { value: 0 };

  // the disc of light
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(R * 2.6, R * 2.6), new THREE.ShaderMaterial({
    uniforms: { uAmt: amt, uTime: { value: 0 } },
    vertexShader: `varying vec2 vP; void main(){ vP = (uv - 0.5) * vec2(2.6, -2.6); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uAmt, uTime; varying vec2 vP; ${GAL_NOISE}
      void main(){
        if (uAmt <= 0.001) discard;
        float r = length(vP);
        if (r > 1.3) discard;
        float spin = uTime * 0.02 * (0.3 / (r + 0.3));                // the inside turns faster
        vec2 p = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * vP;
        float th = atan(p.y, p.x);
        float warp = (fbm(p * 3.0) - 0.5) * 0.9;
        float psi = th - 2.1 * log(max(r, 0.02) / 0.1) + warp;
        float fine = fbm(p * 5.0 + 1.7);
        float major = pow(0.5 + 0.5 * cos(2.0 * psi), 7.0), minor = pow(0.5 + 0.5 * cos(2.0 * psi + 3.14159 + fine), 9.0) * 0.45;
        float arms = (major + minor) * smoothstep(0.08, 0.3, r);
        float clump = 0.45 + 0.9 * fbm(p * 9.0 + 3.1);
        float disk = exp(-r / 0.27) * smoothstep(1.2, 0.5, r);
        float bulge = exp(-pow(r / 0.07, 2.0)) * 1.8 + exp(-r / 0.1) * 0.35;
        vec2 b = mat2(cos(0.5), -sin(0.5), sin(0.5), cos(0.5)) * p;
        float bar = exp(-(pow(b.x / 0.2, 2.0) + pow(b.y / 0.065, 2.0))) * 0.8;
        float dust = pow(0.5 + 0.5 * cos(2.0 * (psi + 0.16)), 18.0) * smoothstep(0.07, 0.22, r) * smoothstep(1.0, 0.35, r);
        dust *= 0.5 + 0.7 * fbm(p * 16.0);
        float knots = smoothstep(0.66, 0.82, fbm(p * 26.0 + 9.0)) * major * smoothstep(0.2, 0.4, r);
        vec3 old = vec3(1.0, 0.84, 0.64), young = vec3(0.5, 0.66, 1.0), core = vec3(1.0, 0.78, 0.5);
        vec3 c = old * disk * 0.28 + young * disk * arms * clump * 2.2 + core * (bulge + bar)
               + vec3(1.0, 0.42, 0.6) * knots * disk * 3.5;
        c *= 1.0 - clamp(dust, 0.0, 0.85);
        c *= 0.5 * uAmt;
        gl_FragColor = vec4(c, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  disc.rotation.x = -Math.PI / 2;
  disc.position.copy(CENTER);
  disc.frustumCulled = false;
  group.add(disc);

  // the nearer stars
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N);
  const c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const core = i < N * 0.18;
    let x: number, y: number, z: number;
    if (core) {
      const r = Math.pow(Math.random(), 2.2) * R * 0.2, a = Math.random() * Math.PI * 2;
      x = Math.cos(a) * r; z = Math.sin(a) * r * 0.85; y = (Math.random() - 0.5) * R * 0.05 * (1 - r / (R * 0.2));
      c.setRGB(1.0, 0.8 + Math.random() * 0.12, 0.55 + Math.random() * 0.15);
    } else {
      const arm = i % 2, r = R * (0.12 + Math.pow(Math.random(), 1.1) * 0.7);
      const a = arm * Math.PI + Math.log(r / (R * 0.1)) * 2.1 + (Math.random() - 0.5) * (0.7 + 90 / r);
      const spread = (Math.random() - 0.5) * R * 0.06;
      x = Math.cos(a) * r + spread; z = Math.sin(a) * r + spread; y = (Math.random() - 0.5) * R * 0.02;
      const blue = Math.random();
      c.setRGB(0.72 + blue * 0.25, 0.8 + blue * 0.15, 1.0);
    }
    pos.set([x + CENTER.x, y + CENTER.y, z + CENTER.z], i * 3); col.set([c.r, c.g, c.b], i * 3);
    size[i] = Math.random() < 0.015 ? 2.6 : 0.7 + Math.random() * 0.8;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aCol", new THREE.BufferAttribute(col, 3));
  g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uAmt: amt, uTime: { value: 0 }, uPx: { value: Math.min(devicePixelRatio, 1.75) }, uCenter: { value: CENTER } },
    vertexShader: `attribute vec3 aCol; attribute float aSize; uniform float uAmt, uTime, uPx; uniform vec3 uCenter; varying vec3 vC; varying float vA;
      void main(){
        vec3 p = position - uCenter;
        float r = length(p.xz) / 900.0; float ang = -uTime * 0.02 * (0.3 / (r + 0.3));
        p.xz = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * p.xz;
        vec4 mv = modelViewMatrix * vec4(p + uCenter, 1.0); gl_Position = projectionMatrix * mv;
        vC = aCol; vA = uAmt * (0.22 + 0.16 * sin(uTime * 2.0 + position.x));
        gl_PointSize = clamp(aSize * uPx * 700.0 / -mv.z, 0.5, 2.6 * uPx); }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA; gl_FragColor = vec4(vC * a, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  group.add(points);
  const discU = (disc.material as THREE.ShaderMaterial).uniforms;
  return { points: group, amt, center: CENTER, update(t: number) { mat.uniforms.uTime.value = t; discU.uTime.value = t; } };
}
