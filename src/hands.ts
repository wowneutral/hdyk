// Moore's hands, made of stars. The hand is a rigged model (the open WebXR "generic hand", MIT licence) with every
// finger joint free to move. Its skin is replaced by tens of thousands of points of light that stream in out of
// the sky and settle on it, lit warm from one side and cold from the other.

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const BASE = import.meta.env.BASE_URL;
const FINGERS = ["index-finger", "middle-finger", "ring-finger", "pinky-finger"];

type Hand = { root: THREE.Group; bones: Record<string, THREE.Object3D>; rest: Map<THREE.Object3D, THREE.Quaternion>; skin: THREE.SkinnedMesh; u: Record<string, THREE.IUniform>; raise: number; side: number };

export async function buildHands(scene: THREE.Scene, camera: THREE.PerspectiveCamera, renderer: THREE.WebGLRenderer) {
  const time = { value: 0 };
  // a dark body under the points, so the far side of the hand and the sky don't show through it
  const body = () => new THREE.MeshBasicMaterial({ color: 0x020308, transparent: true, opacity: 0 });

  /** Scatter points evenly over a skinned mesh, each carrying the bone weights of the skin it sits on. */
  function dust(mesh: THREE.SkinnedMesh, N: number) {
    const G = mesh.geometry, P = G.attributes.position, Nn = G.attributes.normal, SI = G.attributes.skinIndex, SW = G.attributes.skinWeight, ix = G.index!;
    const T = ix.count / 3, cum = new Float32Array(T), v = [0, 1, 2].map(() => new THREE.Vector3()); let sum = 0;
    for (let t = 0; t < T; t++) { v.forEach((q, k) => q.fromBufferAttribute(P, ix.getX(t * 3 + k))); sum += v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).length(); cum[t] = sum; }
    const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), si = new Float32Array(N * 4), sw = new Float32Array(N * 4), rnd = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const r = Math.random() * sum; let lo = 0, hi = T - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; }
      let a = Math.random(), b = Math.random(); if (a + b > 1) { a = 1 - a; b = 1 - b; } const w = [1 - a - b, a, b];
      const bones = new Map<number, number>();
      for (let k = 0; k < 3; k++) {
        const id = ix.getX(lo * 3 + k);
        for (let c = 0; c < 3; c++) { pos[i * 3 + c] += P.getComponent(id, c) * w[k]; nor[i * 3 + c] += Nn.getComponent(id, c) * w[k]; }
        for (let c = 0; c < 4; c++) { const ww = SW.getComponent(id, c) * w[k]; if (ww > 0) bones.set(SI.getComponent(id, c), (bones.get(SI.getComponent(id, c)) ?? 0) + ww); }
      }
      const top = [...bones].sort((x, y) => y[1] - x[1]).slice(0, 4), tot = top.reduce((q, x) => q + x[1], 0) || 1;
      top.forEach(([id, ww], c) => { si[i * 4 + c] = id; sw[i * 4 + c] = ww / tot; });
      rnd.set([Math.random(), Math.random(), Math.random(), Math.pow(Math.random(), 10)], i * 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aN", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("aSI", new THREE.BufferAttribute(si, 4)); g.setAttribute("aSW", new THREE.BufferAttribute(sw, 4)); g.setAttribute("aR", new THREE.BufferAttribute(rnd, 4));
    if (!mesh.skeleton.boneTexture) mesh.skeleton.computeBoneTexture();
    const u: Record<string, THREE.IUniform> = { tBone: { value: mesh.skeleton.boneTexture }, uBind: { value: mesh.bindMatrix }, uForm: { value: 0 }, uTime: time, uPx: { value: Math.min(devicePixelRatio, 1.75) }, uH: { value: 800 } };
    const pts = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `uniform sampler2D tBone; uniform mat4 uBind; uniform float uForm, uTime, uPx, uH; attribute vec3 aN; attribute vec4 aSI, aSW, aR; varying vec3 vC; varying float vA;
        mat4 bone(float i){ int w = textureSize(tBone, 0).x, j = int(i) * 4; ivec2 p = ivec2(j % w, j / w);
          return mat4(texelFetch(tBone, p, 0), texelFetch(tBone, p + ivec2(1, 0), 0), texelFetch(tBone, p + ivec2(2, 0), 0), texelFetch(tBone, p + ivec2(3, 0), 0)); }
        void main(){
          mat4 M = (bone(aSI.x) * aSW.x + bone(aSI.y) * aSW.y + bone(aSI.z) * aSW.z + bone(aSI.w) * aSW.w) * uBind;
          vec3 n = normalize(mat3(viewMatrix) * mat3(M) * aN);
          vec4 mv = viewMatrix * M * vec4(position, 1.0);
          // each point has its own moment to arrive, and comes in on a curl
          float f = smoothstep(aR.x * 0.55, aR.x * 0.55 + 0.45, uForm), away = 1.0 - f;
          float an = aR.y * 6.2832 + away * 5.0 + uTime * 0.2;
          vec3 far = vec3(cos(an), sin(an), aR.z - 0.5) * (1.0 + aR.z * 5.0); far.y -= 1.5;
          mv.xyz += far * away * away * 1.6 + n * (0.006 + 0.008 * sin(uTime * 1.3 + aR.y * 40.0));
          // a few never quite settle: they lift off the skin and drift away
          float loose = step(0.965, aR.z) * f; float up = fract(uTime * 0.12 + aR.x);
          mv.xyz += loose * up * (n * 0.9 + vec3(0.25 * sin(uTime + aR.y * 30.0), 0.7, 0.0));
          gl_Position = projectionMatrix * mv;
          vec3 V = normalize(-mv.xyz); float rim = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 2.2);
          float key = clamp(dot(n, normalize(vec3(0.75, 0.5, 0.5))), 0.0, 1.0), cold = clamp(dot(n, normalize(vec3(-0.9, 0.15, 0.25))), 0.0, 1.0);
          vC = vec3(1.0, 0.66, 0.36) * key * key * 1.25 + vec3(0.3, 0.52, 1.0) * cold * 0.85 + vec3(0.7, 0.83, 1.0) * rim * 0.2 + vec3(0.035, 0.05, 0.09);
          vC += vec3(1.0, 0.95, 0.88) * aR.w * 1.8 * (0.6 + 0.4 * sin(uTime * 3.0 + aR.y * 50.0));
          vA = mix(0.5, 1.0, f) * smoothstep(0.0, 0.15, uForm) * (1.0 - loose * up);
          gl_PointSize = clamp((0.013 + 0.045 * aR.w) * uH / -mv.z, 1.0, 9.0 * uPx); }`,
      fragmentShader: `varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.12, d) * vA; if (a < 0.01) discard; gl_FragColor = vec4(vC * a * 0.6, a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    }));
    pts.frustumCulled = false; pts.renderOrder = 12;
    return { pts, u };
  }

  const loader = new GLTFLoader();
  const tune = { rot: new THREE.Euler(0, 1.57, 3.14), scale: 19, x: 1.95, y: -0.1, z: 9, curlAxis: new THREE.Vector3(1, 0, 0), curlSign: 1, extra: 0, px: 0.27, py: 0.84, ps: 0.36 };

  async function load(file: string, side: number): Promise<Hand> {
    const g = await loader.loadAsync(`${BASE}models/${file}.glb`);
    const root = new THREE.Group(); const inner = g.scene; root.add(inner);
    const bones: Record<string, THREE.Object3D> = {}; const rest = new Map<THREE.Object3D, THREE.Quaternion>();
    let skin!: THREE.SkinnedMesh;
    inner.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) { skin = o as THREE.SkinnedMesh; skin.material = body(); skin.frustumCulled = false; skin.renderOrder = 11; }
      if (o.name) { bones[o.name] = o; rest.set(o, o.quaternion.clone()); }
    });
    // centre the model on its palm so it turns about the middle of the hand
    const box = new THREE.Box3().setFromObject(inner); inner.position.sub(box.getCenter(new THREE.Vector3()));
    root.visible = false; scene.add(root);
    const { pts, u } = dust(skin, 60000); root.add(pts);
    return { root, bones, rest, skin, u, raise: 0, side };
  }
  const hands = await Promise.all([load("hand_left", -1), load("hand_right", 1)]);

  const q = new THREE.Quaternion();
  /** Curl the fingers: 0 = open flat, 1 = a loose fist. */
  function curl(h: Hand, amount: number, t: number) {
    FINGERS.forEach((f, i) => {
      const a = amount * (1.25 + i * 0.05) + Math.sin(t * 0.9 + i * 1.3 + h.side) * 0.03;
      for (const [part, k] of [["phalanx-proximal", 1.0], ["phalanx-intermediate", 1.15], ["phalanx-distal", 0.7]] as const) {
        const b = h.bones[`${f}-${part}`]; if (!b) continue;
        b.quaternion.copy(h.rest.get(b)!).multiply(q.setFromAxisAngle(tune.curlAxis, tune.curlSign * a * k));
      }
    });
    for (const [part, k] of [["thumb-phalanx-proximal", 0.5], ["thumb-phalanx-distal", 0.7]] as const) {
      const b = h.bones[part]; if (b) b.quaternion.copy(h.rest.get(b)!).multiply(q.setFromAxisAngle(tune.curlAxis, tune.curlSign * amount * k));
    }
  }

  const pointer = new THREE.Vector2(), ps = new THREE.Vector2();
  addEventListener("pointermove", (e) => pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1));
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), e = new THREE.Euler(), qq = new THREE.Quaternion();

  return {
    hands, tune,
    /** 0 = out of sight below the frame, 1 = held up in front of you, fingers open. */
    setRaise(i: number, v: number) { const h = hands[i]; if (!h) return; h.raise = v; h.root.visible = v > 0.001; },
    hide() { hands.forEach((h) => { h.raise = 0; h.root.visible = false; }); },
    update(t: number) {
      time.value = t;
      ps.lerp(pointer, 0.06);
      camera.getWorldDirection(fwd); right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
      const W = innerWidth, H = innerHeight, portrait = W / H < 0.8, unit = H / (2 * tune.z * Math.tan((25 * Math.PI) / 180));
      // on a wide screen the pair stands to the right of the words. Where that space is narrow they shrink to fit it, so
      // no finger lies on a line of text or leaves the picture. (The middle of the view is at 62% of the screen.)
      const words = 620 - Math.min(56, Math.max(20, W * 0.034)), span = 7.3 * unit, k = portrait ? 1 : Math.min(1, (W - words - 36) / span), half = (span * k) / 2;
      const mid = (Math.min(Math.max(0.62 * W + 1.1 * unit, words + 18 + half), W - 18 - half) - 0.62 * W) / unit;
      for (const h of hands) {
        if (!h.root.visible) continue;
        const r = h.raise, ease = r * r * (3 - 2 * r);
        // on a tall screen the text fills the lower half, so the hands are smaller and sit in the sky above it
        const x = h.side * tune.x * (portrait ? tune.px : k) + (portrait ? 0 : mid), y = tune.y - (1 - ease) * 2.2 + Math.sin(t * 0.7 + h.side) * 0.08 + (portrait ? tune.py : 0);
        h.root.position.copy(camera.position).addScaledVector(fwd, tune.z).addScaledVector(right, x).addScaledVector(up, y);
        // palm towards you, tipping a little with the pointer, as if you were turning your own hand over
        e.set(tune.rot.x + ps.y * 0.35 - (1 - ease) * 0.9, -h.side * tune.rot.y + ps.x * 0.5 - h.side * 0.12, tune.rot.z + h.side * (1 - ease) * 0.5);
        h.root.quaternion.copy(camera.quaternion).multiply(qq.setFromEuler(e));
        h.root.scale.setScalar(tune.scale * (portrait ? tune.ps : k));
        // the points gather first, then the solid hand is there under them
        h.u.uForm.value = r; h.u.uPx.value = renderer.getPixelRatio(); h.u.uH.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
        (h.skin.material as THREE.MeshBasicMaterial).opacity = 0.9 * Math.max(0, (r - 0.72) / 0.28);
        curl(h, (1 - ease) * 0.9 + 0.06 + tune.extra, t);
      }
    },
  };
}
