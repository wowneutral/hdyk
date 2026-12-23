// Outer space, as real as we can make it: the sky is NASA's Deep Star Map (Gaia, Hipparcos and Tycho data),
// and your reasons fly up into it and become a constellation. Points, thin lines and sprites only, so it stays fast.

import * as THREE from "three";
import gsap from "gsap";
import { BloomEffect, EffectComposer, EdgeDetectionMode, EffectPass, SMAAEffect, SMAAPreset, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
import { GradeEffect } from "./fx";
import { makeGlare, makeLeaving, makeSunrise } from "./sunfilm";
import { pace } from "./pace";
import { album } from "./pictures";
import { doze, small } from "./tidy";
import { Text } from "troika-three-text";
import labelFont from "@fontsource/jost/files/jost-latin-400-normal.woff?url";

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

// how many real pixels go into one dot of light. It follows the sharpness of the picture, so stars never change size
const DOTS: { u: { value: number }; most: number }[] = [];
const dots = (most: number) => { const u = { value: Math.min(devicePixelRatio, most) }; DOTS.push({ u, most }); return u; };
const setDots = (ratio: number) => DOTS.forEach((d) => (d.u.value = Math.min(ratio, d.most)));

export type StarNode = { group: THREE.Group; text: Text; glow: THREE.Mesh; color: THREE.Color; pos: THREE.Vector3; dy?: number; dx?: number };

export function buildSpace(canvas: HTMLCanvasElement, onReady: () => void) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false });
  const DPR = Math.min(devicePixelRatio, 1.75); renderer.setPixelRatio(DPR);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 8000);

  // ---------------------------------------------------------------- the sky: a real all-sky map
  const book = album("sky"), skyTex = book.load(small ? "sky_4k.jpg" : "sky_8k.jpg", onReady); book.close();
  skyTex.colorSpace = THREE.SRGBColorSpace;
  skyTex.anisotropy = 8; skyTex.wrapS = THREE.RepeatWrapping;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 96, 48), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { tSky: { value: skyTex }, uExp: { value: 1.9 }, uDim: { value: 1 } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    // look the direction up in the map for every pixel, not every corner of the ball: near the poles the corners are
    // too few, and the stars smear into streaks
    fragmentShader: `uniform sampler2D tSky; uniform float uExp, uDim; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float u = atan(d.z, -d.x) / 6.2831853, v = asin(clamp(d.y, -1.0, 1.0)) / 3.1415927 + 0.5;
        float a = fract(u), b = fract(u + 0.5) - 0.5; u = fwidth(a) <= fwidth(b) + 1e-5 ? a : b;                 // no seam where the map's two edges meet
        vec3 c = texture2D(tSky, vec2(1.0 - u, v)).rgb; gl_FragColor = vec4(c * uExp * uDim, 1.0); }`,
  }));
  sky.rotation.set(0.9, 3.25, 0.45);   // the bright core of the Milky Way across the frame
  const sky0 = sky.quaternion.clone(), UPY = new THREE.Vector3(0, 1, 0), turnQ = new THREE.Quaternion();
  scene.add(sky);

  // a sparse layer of near stars, so the sky has depth when the camera moves
  const stars = makeStars();
  scene.add(stars.points);

  // the sun, as real footage: its edge for the opening titles, an eruption for the long pull back, and the glare
  // it shrinks to when it is only one star among the others. SUN is its radius in this scene's units.
  const SUN = 0.324, sunrise = makeSunrise(), leaving = makeLeaving(SUN), glare = makeGlare(0.4, true);
  scene.add(sunrise.mesh, leaving.mesh, glare.mesh);

  // ---------------------------------------------------------------- the constellation
  const con = new THREE.Group();
  scene.add(con);
  const nodes: StarNode[] = [];
  const links: THREE.Mesh[] = [];
  const glowGeo = new THREE.PlaneGeometry(1, 1);
  const LINE = new THREE.Color(0.55, 0.68, 1.0);

  function glowMat(color: THREE.Color) {
    return new THREE.ShaderMaterial({
      uniforms: { uColor: { value: color }, uAmt: { value: 0 }, uShade: { value: 1 }, uSize: { value: 1 }, uTime: { value: 0 } },
      vertexShader: `uniform float uSize; varying vec2 vUv; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.0,0.0,0.0,1.0); mv.xy += position.xy * 2.4 * uSize; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uAmt, uShade, uTime; varying vec2 vUv;
        void main(){ vec2 p = vUv - 0.5; float r = length(p);
          float tw = 0.92 + 0.08 * sin(uTime * 3.1) * sin(uTime * 1.7 + 2.0);
          float core = 0.0007 / (r * r + 0.0004) * tw;
          // a faint four-point diffraction spike, like a telescope photo
          float spike = (exp(-abs(p.y) * 260.0) + exp(-abs(p.x) * 260.0)) * exp(-r * 9.0) * 0.55;
          float halo = exp(-r * 14.0) * 0.25;
          vec3 c = mix(uColor, vec3(1.0), clamp(core * 0.4, 0.0, 0.85)) * (core + spike + halo);
          float a = clamp(core + spike + halo, 0.0, 1.0) * uAmt * uShade;
          gl_FragColor = vec4(c * uAmt * uShade, a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
  }

  function label(s: string, size: number, bold = false) {
    const t = new Text();
    t.text = s; t.font = labelFont; t.fontSize = size; t.color = bold ? 0xe6e6e6 : 0xd8d8d8; t.anchorX = "left"; t.anchorY = "middle";
    t.maxWidth = 6; t.fillOpacity = 0; t.letterSpacing = 0.005;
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
    const text = label(s, opts.root ? 0.43 : 0.31, !!opts.root);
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
    // it leaves from close to the camera, where its words would be huge and cut off: only the light flies, and the words come once it is nearly there
    tl.to(n.text, { fillOpacity: 1, duration: 0.9, ease: "power1.inOut" }, dur * 0.66);
    tl.to(p, { t: 1, duration: dur, ease: "power2.inOut", onUpdate: () => { curve.getPoint(p.t, n.group.position); trail.emit(n.group.position, n.color, 2); } }, 0);
    tl.to((n.glow.material as THREE.ShaderMaterial).uniforms.uAmt, { value: 1, duration: dur * 0.6, ease: "power2.in" }, dur * 0.3);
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

  /** The constellation goes out while a title is on screen and comes back after it, so the two never print on top of each other. */
  function hush(on: boolean) {
    nodes.forEach((n) => { gsap.to((n.glow.material as THREE.ShaderMaterial).uniforms.uAmt, { value: on ? 0 : 1, duration: 0.5, overwrite: true }); if (on) n.text.visible = false; else gsap.delayedCall(0.4, () => { n.text.visible = true; }); });
    links.forEach((l) => gsap.to((l as THREE.Mesh).material as THREE.MeshBasicMaterial, { opacity: on ? 0 : 0.55, duration: 0.5 }));
  }

  function clear() {
    nodes.splice(0).forEach((n) => { con.remove(n.group); n.text.dispose(); });
    links.splice(0).forEach((l) => con.remove(l));
    con.rotation.set(0, 0, 0);
  }

  /** How far the words stand off from their star, so the glare never covers the first letter. */
  const gap = (n: StarNode) => (n.text.fontSize as number) * 1.05 + 0.16 + Math.max(0, ((n.glow.material as THREE.ShaderMaterial).uniforms.uSize.value as number) - 1.5) * 0.13;

  // ---------------------------------------------------------------- camera rig: orbit a target, drift, follow the pointer a little
  const camUp = new THREE.Vector3(), camRight = new THREE.Vector3(), tmpW = new THREE.Vector3(), tmpO = new THREE.Vector3();
  const rig = { target: new THREE.Vector3(0, 0, 0), dist: 12, yaw: 0.35, pitch: 0.12, drift: 1, fov: 50, offset: 1, /** on a phone: how much higher the picture sits, and how much further off, so it stays clear of the words */ raise: 0, back: 1, /** and where on the screen the words begin: stars go out before they get there */ floor: 1e9 };
  // a film can take the camera out of the rig's hands: a place, a point to look at, a lens, a lean, and how far the pointer may push it
  const free = { on: false, pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 50, roll: 0, sway: 0 };
  const pointer = new THREE.Vector2(), ps = new THREE.Vector2();
  addEventListener("pointermove", (e) => pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  // ---------------------------------------------------------------- post: bloom on the bright stars only, a whisper of grain
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new BloomEffect({ luminanceThreshold: 0.75, luminanceSmoothing: 0.2, intensity: 1.1, mipmapBlur: true, radius: 0.7, resolutionScale: 0.5 });
  composer.addPass(new EffectPass(camera, bloom, new VignetteEffect({ offset: 0.35, darkness: 0.55 }), new ToneMappingEffect({ mode: ToneMappingMode.AGX }), new GradeEffect(new THREE.Vector3(-0.015, 0.0, 0.03), new THREE.Vector3(0.02, 0.01, -0.01), 1.22)));
  // smoothing jagged edges has to come last, in a pass of its own: it reads the finished picture. Sharing a pass
  // made it read the raw one, and paint unlit pixels back in around everything bright.
  composer.addPass(new EffectPass(camera, new SMAAEffect({ preset: SMAAPreset.MEDIUM, edgeDetectionMode: EdgeDetectionMode.COLOR })));

  let w = 1, h = 1, running = true;
  function resize() { w = canvas.clientWidth; h = canvas.clientHeight; camera.aspect = w / h; if (!running) return; renderer.setSize(w, h, false); composer.setSize(w, h); }
  new ResizeObserver(resize).observe(canvas); resize();
  const keep = pace(DPR, (r) => { renderer.setPixelRatio(r); setDots(r); resize(); });

  const clock = new THREE.Timer();
  const listeners: ((t: number, dt: number) => void)[] = [], befores: ((t: number) => void)[] = [], afters: (() => void)[] = [];
  const loop = (now: number) => {
    clock.update(now);
    const real = clock.getDelta(), dt = Math.min(real, 0.05), t = clock.getElapsed(); keep.frame(real);
    stars.update(t);
    trail.update(dt);
    ps.lerp(reduce.matches ? new THREE.Vector2() : pointer, 0.04);
    if (!reduce.matches) rig.yaw += dt * 0.012 * rig.drift;
    const yaw = rig.yaw + ps.x * 0.08, pitch = rig.pitch + ps.y * 0.04, dist = rig.dist * rig.back;
    camera.position.set(
      rig.target.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      rig.target.y + Math.sin(pitch) * dist,
      rig.target.z + Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    if (free.on) camera.position.copy(free.pos);
    // shift the picture beside the text (desktop) or above it (phone)
    const portrait = camera.aspect < 0.8;
    const ox = portrait ? 0 : 0.12 * rig.offset, oy = portrait ? (0.23 + rig.raise) * rig.offset : 0;
    const base = (free.on ? free.fov : rig.fov) * (portrait ? 1.3 : 1);
    // on a phone the picture also comes closer as it moves up out of the way of the words
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan((Math.tan(THREE.MathUtils.degToRad(base) / 2) * (1 + 2 * oy)) / Math.pow(portrait ? 1 + 0.32 * rig.offset : 1, 2)));
    camera.setViewOffset(w * (1 + 2 * ox), h * (1 + 2 * oy), 0, 2 * oy * h, w, h);
    camera.updateProjectionMatrix();
    if (free.on) {
      camera.up.set(0, 1, 0); camera.lookAt(free.look); camera.updateMatrix(); camUp.setFromMatrixColumn(camera.matrix, 1); camRight.setFromMatrixColumn(camera.matrix, 0);
      camera.position.addScaledVector(camRight, ps.x * free.sway).addScaledVector(camUp, ps.y * free.sway * 0.6); camera.lookAt(free.look); if (free.roll) camera.rotateZ(free.roll);
    } else camera.lookAt(rig.target);
    // as the camera circles, the sky goes round with it and only sways a little behind, so the Milky Way never leaves the picture
    if (!free.on) { const a = rig.yaw - 0.35; sky.quaternion.copy(sky0).premultiply(turnQ.setFromAxisAngle(UPY, a - 0.2 * Math.sin(a * 0.8) + 0.05)); }
    sky.position.copy(camera.position);      // the sky is infinitely far away: it never slides or runs out
    // labels keep a readable size on screen however far back the camera pulls
    const k = Math.max(1, dist / 12) * (camera.aspect < 0.8 ? 0.5 : 1);
    // stars that land on the same patch of sky would print their words on top of each other. Measure each
    // label on screen, go down the screen from the top, and push any label that would cover one already
    // placed down beneath it. Labels ease to their new place and ease back when the stars part.
    camUp.setFromMatrixColumn(camera.matrixWorld, 1); camRight.setFromMatrixColumn(camera.matrixWorld, 0);
    const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const items: { i: number; x: number; y: number; w: number; h: number; wpp: number }[] = [], lights: { i: number; x: number; y: number; w: number; h: number }[] = [], side = nodes.map((n) => gap(n) * k), drop = nodes.map(() => 0);
    nodes.forEach((n, i) => {
      n.group.getWorldPosition(tmpW);
      const p = project(tmpW); if (!p.visible) return;
      { const s = Math.min(1, Math.max(0, (rig.floor - p.y) / 30)), m = n.text.material as THREE.Material; (n.glow.material as THREE.ShaderMaterial).uniforms.uShade.value = s; if (m.opacity !== s) { m.transparent = true; m.opacity = s; } }
      const wpp = (2 * camera.position.distanceTo(tmpW) * tanH) / (h * (1 + 2 * oy));        // world units per screen pixel there
      const bb = (n.text as unknown as { textRenderInfo?: { blockBounds: number[] } }).textRenderInfo?.blockBounds;
      const wpx = bb ? ((bb[2] - bb[0]) * k) / wpp : 220, hpx = bb ? ((bb[3] - bb[1]) * k) / wpp : 18;
      // words go to the right of their star. If they would run off the edge of the screen they go to the left instead,
      // and if they don't fit there either, underneath
      const g = (gap(n) * k) / wpp; let x = p.x + g, y = p.y;
      if (x + wpx > w - 8) { if (p.x - g - wpx >= 8) x = p.x - g - wpx; else { x = Math.max(8, w - 8 - wpx); y += g * 0.9; } }
      side[i] = (x - p.x) * wpp; drop[i] = (y - p.y) * wpp;
      items.push({ i, x, y, w: wpx + 10, h: Math.max(12, hpx) + 6, wpp });
      const r = Math.max(9, (0.15 * ((n.glow.material as THREE.ShaderMaterial).uniforms.uSize.value as number) * k) / wpp); lights.push({ i, x: p.x - r, y: p.y, w: r * 2, h: r * 2 });
    });
    items.sort((a, b) => a.y - b.y);
    const placed: typeof items = [], push = nodes.map(() => 0);
    for (const it of items) {
      let y = it.y;
      for (let guard = 0, moved = true; moved && guard < 12; guard++) {
        moved = false;
        for (const q of placed) if (it.x < q.x + q.w && q.x < it.x + it.w && Math.abs(y - q.y) < (it.h + q.h) / 2 - 0.5) { y = q.y + (it.h + q.h) / 2; moved = true; }
        // and no star may shine on top of another star's words
        for (const q of lights) if (q.i !== it.i && it.x < q.x + q.w && q.x < it.x + it.w && Math.abs(y - q.y) < (it.h + q.h) / 2 - 0.5) { y = q.y + (it.h + q.h) / 2; moved = true; }
      }
      placed.push({ ...it, y });
      push[it.i] = (y - it.y) * it.wpp;
    }
    nodes.forEach((n, i) => {
      (n.glow.material as THREE.ShaderMaterial).uniforms.uTime.value = t + n.pos.x;
      n.text.quaternion.copy(con.quaternion).invert().multiply(camera.quaternion); n.text.scale.setScalar(k);
      const dn = (push[i] + drop[i]) / k, sd = side[i] / k; n.dy = (n.dy ?? 0) + (dn - (n.dy ?? 0)) * Math.min(1, dt * 6); n.dx = (n.dx ?? sd) + (sd - (n.dx ?? sd)) * Math.min(1, dt * 6);   // kept in label sizes, so a fast pull back never drags the words over their star
      // the label's offset, along the screen's down direction, written in the star's own space
      n.group.getWorldPosition(tmpW);
      tmpO.copy(tmpW).addScaledVector(camUp, -n.dy * k).addScaledVector(camRight, n.dx * k);
      n.group.worldToLocal(tmpO);
      n.text.position.copy(tmpO);
    });
    listeners.forEach((f) => f(t, dt));
    leaving.update(); sunrise.setAspect(camera.aspect); glare.update();
    camera.updateMatrixWorld(); befores.forEach((f) => f(t)); composer.render(dt); afters.forEach((f) => f());
  };
  renderer.setAnimationLoop(loop);

  function project(p: THREE.Vector3) {
    const v = p.clone().project(camera);
    return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, visible: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 };
  }

  return {
    renderer, scene, camera, rig, free, bloom, skyTex, dots, con, nodes, links, sky, stars, addNode, sunrise, leaving, glare, SUN, starsDim: stars.dim, skyDim: (sky.material as THREE.ShaderMaterial).uniforms.uDim, link, rise, ignite, flare, remove, clear, hush, trail, project,
    onFrame: (f: (t: number, dt: number) => void) => listeners.push(f),
    /** Work to do just before, and just after, each picture is drawn. */
    around(before: (t: number) => void, after: () => void) { befores.push(before); afters.push(after); },
    pause(p: boolean) { if (p === !running) return; running = !p; renderer.setAnimationLoop(p ? null : loop); if (p) doze(renderer, composer); else { resize(); keep.rest(); } },
    /** The page has finished loading: start judging the speed from here. */
    rest() { keep.rest(); },
    /** Draw one picture now, whether or not anyone can see it. */
    draw() { loop(performance.now()); },
    /** Draw one picture, as if the clock stood at t. */
    still(t: number) { loop(t * 1000); },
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
    uniforms: { uTime: { value: 0 }, uPx: dots(1.5), uDim: { value: 1 } },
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
    uniforms: { uPx: dots(1.5) },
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
      active = 4;             // seconds, not frames: on a fast screen a frame count ran out while sparks were still flying
    },
    update(dt: number) {
      if (active <= 0) return;            // nothing in flight: skip the work
      active -= dt;
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) continue;
        life[i] = Math.max(0, life[i] - dt * 0.8);
        pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      }
      g.attributes.position.needsUpdate = true; g.attributes.aLife.needsUpdate = true; g.attributes.aCol.needsUpdate = true;
    },
  };
}
