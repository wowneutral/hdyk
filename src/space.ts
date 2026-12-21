// Outer space, as real as we can make it: the sky is NASA's Deep Star Map (Gaia, Hipparcos and Tycho data),
// and your reasons fly up into it and become a constellation. Points, thin lines and sprites only, so it stays fast.

import * as THREE from "three";
import gsap from "gsap";
import { BloomEffect, EffectComposer, EffectPass, FXAAEffect, NoiseEffect, BlendFunction, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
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
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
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
    fragmentShader: `uniform float uAmt, uTime; varying vec2 vUv;
      void main(){ vec2 p = vUv - 0.5; float r = length(p);
        float pulse = 0.88 + 0.12 * sin(uTime * 1.6);
        float core = 0.00035 / (r * r + 0.00004) * pulse;
        float rays = pow(abs(cos(atan(p.y, p.x) * 6.0 + uTime * 0.1)), 40.0) * exp(-r * 9.0) * 0.4;
        float halo = exp(-r * 12.0) * 0.3;
        vec3 c = vec3(1.0, 0.82, 0.6) * (core + rays) + vec3(1.0, 0.55, 0.25) * halo;
        float a = clamp(core + rays + halo, 0.0, 1.0) * uAmt; gl_FragColor = vec4(c * uAmt, a); }`,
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
  const rig = { target: new THREE.Vector3(0, 0, 0), dist: 12, yaw: 0.35, pitch: 0.12, drift: 1, fov: 50 };
  const pointer = new THREE.Vector2(), ps = new THREE.Vector2();
  addEventListener("pointermove", (e) => pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  // ---------------------------------------------------------------- post: bloom on the bright stars only, a whisper of grain
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new BloomEffect({ luminanceThreshold: 0.75, luminanceSmoothing: 0.2, intensity: 1.1, mipmapBlur: true, radius: 0.7, resolutionScale: 0.5 });
  const noise = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false }); noise.blendMode.opacity.value = 0.06;
  composer.addPass(new EffectPass(camera, bloom, new VignetteEffect({ offset: 0.35, darkness: 0.55 }), new ToneMappingEffect({ mode: ToneMappingMode.AGX }), noise, new FXAAEffect()));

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
    // stars that land on the same patch of sky would print their words on top of each other: when two word
    // blocks overlap on screen, the later one slides down beneath the first, and slides back when they part
    const pts = nodes.map((n) => project(n.pos));
    const shift = nodes.map(() => 0);
    for (let i = 0; i < nodes.length; i++) for (let j = 0; j < i; j++) {
      if (!pts[i].visible || !pts[j].visible) continue;
      if (Math.abs(pts[i].y - pts[j].y) < 30 && Math.abs(pts[i].x - pts[j].x) < 330 && shift[j] === 0) shift[i] = -1;
    }
    nodes.forEach((n, i) => {
      (n.glow.material as THREE.ShaderMaterial).uniforms.uTime.value = t + n.pos.x;
      n.text.quaternion.copy(camera.quaternion); n.text.scale.setScalar(k); n.text.position.x = 0.22 * k;
      n.dy = (n.dy ?? 0) + ((shift[i] * 0.9 * k) - (n.dy ?? 0)) * Math.min(1, dt * 6);
      n.text.position.y = n.dy;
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

// ---------------------------------------------------------------- a spiral galaxy made of points: you live two thirds of the way out

function makeGalaxy() {
  const N = 140000, R = 900, CENTER = new THREE.Vector3(-560, -40, -120);
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N);
  const c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const core = i < N * 0.22;
    let x: number, y: number, z: number;
    if (core) {
      const r = Math.pow(Math.random(), 2.2) * R * 0.22, a = Math.random() * Math.PI * 2;
      x = Math.cos(a) * r; z = Math.sin(a) * r * 0.85; y = (Math.random() - 0.5) * R * 0.06 * (1 - r / (R * 0.22));
      c.setRGB(1.0, 0.82 + Math.random() * 0.1, 0.55 + Math.random() * 0.15);
    } else {
      const arm = i % 4, r = R * (0.12 + Math.pow(Math.random(), 0.8) * 0.88);
      const a = (arm / 4) * Math.PI * 2 + Math.log(r / (R * 0.1)) * 2.1 + (Math.random() - 0.5) * (0.5 + 120 / r);
      const spread = (Math.random() - 0.5) * R * 0.05;
      x = Math.cos(a) * r + spread; z = Math.sin(a) * r + spread; y = (Math.random() - 0.5) * R * 0.025;
      const blue = Math.random();
      c.setRGB(0.7 + blue * 0.25, 0.8 + blue * 0.15, 1.0);
      if (Math.random() < 0.04) c.setRGB(1.0, 0.55, 0.7);          // star-forming knots
    }
    pos.set([x + CENTER.x, y + CENTER.y, z + CENTER.z], i * 3); col.set([c.r, c.g, c.b], i * 3);
    size[i] = Math.random() < 0.02 ? 3.5 : 1 + Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aCol", new THREE.BufferAttribute(col, 3));
  g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uAmt: { value: 0 }, uTime: { value: 0 }, uPx: { value: Math.min(devicePixelRatio, 1.5) }, uCenter: { value: CENTER } },
    vertexShader: `attribute vec3 aCol; attribute float aSize; uniform float uAmt, uTime, uPx; uniform vec3 uCenter; varying vec3 vC; varying float vA;
      void main(){
        vec3 p = position - uCenter;
        float r = length(p.xz); float ang = uTime * 0.02 * (300.0 / (r + 300.0));     // inner stars orbit faster
        p.xz = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * p.xz;
        vec4 mv = modelViewMatrix * vec4(p + uCenter, 1.0); gl_Position = projectionMatrix * mv;
        vC = aCol; vA = uAmt;
        gl_PointSize = clamp(aSize * uPx * 900.0 / -mv.z, 0.6, 4.0 * uPx); }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA * 0.9; gl_FragColor = vec4(vC * a * 1.3, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  // the bright bulge at the middle
  const gc = document.createElement("canvas"); gc.width = gc.height = 256;
  const gx = gc.getContext("2d")!; const rg = gx.createRadialGradient(128, 128, 0, 128, 128, 128);
  rg.addColorStop(0, "rgba(255,250,235,1)"); rg.addColorStop(0.08, "rgba(255,226,180,0.9)"); rg.addColorStop(0.25, "rgba(255,200,150,0.35)"); rg.addColorStop(0.5, "rgba(180,150,220,0.12)"); rg.addColorStop(1, "rgba(0,0,0,0)");
  gx.fillStyle = rg; gx.fillRect(0, 0, 256, 256);
  const bulge = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  bulge.position.copy(CENTER); bulge.scale.setScalar(R * 1.4);
  points.add(bulge);
  return { points, amt: mat.uniforms.uAmt, center: CENTER, update(t: number) { mat.uniforms.uTime.value = t; bulge.material.opacity = mat.uniforms.uAmt.value * 1.0; } };
}
