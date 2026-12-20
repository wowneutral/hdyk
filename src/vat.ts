// The vat: a brain in a jar of glowing fluid on a lab bench, wired to a machine. Above it floats a hologram,
// a live picture of Descartes' room: what the brain is "seeing". The buttons in the chapter send signals
// down the cables, and the room in the hologram changes.

import * as THREE from "three";
import gsap from "gsap";

// ---------------------------------------------------------------- noise for sculpting the brain
function hash3(x: number, y: number, z: number) { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x: number, y: number, z: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const L = (a: number, b: number, t: number) => a + (b - a) * t;
  return L(
    L(L(hash3(ix, iy, iz), hash3(ix + 1, iy, iz), u), L(hash3(ix, iy + 1, iz), hash3(ix + 1, iy + 1, iz), u), v),
    L(L(hash3(ix, iy, iz + 1), hash3(ix + 1, iy, iz + 1), u), L(hash3(ix, iy + 1, iz + 1), hash3(ix + 1, iy + 1, iz + 1), u), v), w);
}
/** Ridged noise: sharp crests with soft valleys, which is what folded cortex looks like. */
function ridged(x: number, y: number, z: number) {
  let s = 0, a = 0.6, f = 1;
  for (let i = 0; i < 3; i++) { s += a * (1 - Math.abs(vnoise(x * f, y * f, z * f) * 2 - 1)) ** 2; f *= 2.1; a *= 0.45; }
  return s;
}

function makeBrain() {
  const g = new THREE.IcosahedronGeometry(1, 48);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = v.clone().normalize();
    // overall shape: longer front to back, flatter underneath, two hemispheres
    let r = 1;
    r *= 1 - 0.16 * Math.exp(-((n.x / 0.07) ** 2)) * THREE.MathUtils.smoothstep(n.y, -0.3, 0.4);   // the fissure between hemispheres
    r *= 1 - 0.12 * THREE.MathUtils.smoothstep(-n.y, 0.2, 1.0);                                       // flatter base
    r += 0.06 * Math.exp(-(((n.y + 0.25) / 0.2) ** 2)) * Math.exp(-(((n.z - 0.2) / 0.35) ** 2));       // temporal lobes
    r += 0.075 * (ridged(n.x * 4.2, n.y * 4.2, n.z * 4.2) - 0.45);                                     // the folds
    v.copy(n).multiplyScalar(r);
    v.set(v.x * 0.82, v.y * 0.68, v.z * 1.0);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xd9a19b, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.28, sheen: 0.6, sheenColor: new THREE.Color(0xffc7c0), sheenRoughness: 0.5,
    emissive: 0x000000,
  });
  const brain = new THREE.Mesh(g, mat);
  // cerebellum and brain stem
  const cb = new THREE.Mesh(new THREE.SphereGeometry(0.36, 48, 24), mat);
  cb.scale.set(1.25, 0.6, 0.85); cb.position.set(0, -0.42, -0.62);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.6, 24), mat);
  stem.position.set(0, -0.72, -0.35); stem.rotation.x = 0.35;
  const group = new THREE.Group();
  group.add(brain, cb, stem);
  return { group, mat, geo: g };
}

// ---------------------------------------------------------------- the lab

export function buildVat(scene: THREE.Scene) {
  const lab = new THREE.Group();
  lab.position.set(40, 0, 0);
  lab.visible = false;
  scene.add(lab);

  // floor with a faint grid, and a steel bench
  const gc = document.createElement("canvas"); gc.width = gc.height = 256;
  const gx = gc.getContext("2d")!; gx.fillStyle = "#06090b"; gx.fillRect(0, 0, 256, 256);
  gx.strokeStyle = "rgba(90,200,230,0.18)"; gx.lineWidth = 2; gx.strokeRect(0, 0, 256, 256);
  const gridTex = new THREE.CanvasTexture(gc); gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping; gridTex.repeat.set(30, 30); gridTex.colorSpace = THREE.SRGBColorSpace;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: gridTex, roughness: 0.32, metalness: 0.7, emissiveMap: gridTex, emissive: 0x6fd8ff, emissiveIntensity: 0.15 }));
  floor.rotation.x = -Math.PI / 2; lab.add(floor);
  const steel = new THREE.MeshStandardMaterial({ color: 0x23292d, roughness: 0.28, metalness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x0c0f11, roughness: 0.5, metalness: 0.6 });
  const bench = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.06, 1.4), steel); bench.position.set(0, 0.92, 0); lab.add(bench);
  for (const [x, z] of [[-1.3, -0.6], [1.3, -0.6], [-1.3, 0.6], [1.3, 0.6]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, 0.06), steel); leg.position.set(x, 0.46, z); lab.add(leg); }

  // the jar: a steel base and lid, thick glass, glowing fluid
  const J = new THREE.Vector3(0, 0.95, 0), R = 0.5, H = 1.05;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.08, R + 0.12, 0.12, 64), steel); base.position.set(0, J.y + 0.06, 0); lab.add(base);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.06, R + 0.06, 0.1, 64), steel); lid.position.set(0, J.y + H + 0.17, 0); lab.add(lid);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R + 0.065, 0.015, 8, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.6, 2.0), toneMapped: false }));
  ring.rotation.x = Math.PI / 2; ring.position.set(0, J.y + 0.13, 0); lab.add(ring);

  const fluid = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.02, R - 0.02, H - 0.08, 64, 1), new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPulse: { value: 0 } },
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vW; void main(){ vP = position; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uTime, uPulse; varying vec3 vP; varying vec3 vN; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1.0 - abs(dot(normalize(vN), V)), 2.0);
        float y = vP.y / ${(H - 0.08).toFixed(3)} + 0.5;
        float caust = n(vec2(atan(vP.z, vP.x) * 6.0, y * 8.0 - uTime * 0.6)) * n(vec2(atan(vP.z, vP.x) * 11.0 + 3.0, y * 13.0 + uTime * 0.4));
        vec3 c = mix(vec3(0.02, 0.22, 0.26), vec3(0.05, 0.55, 0.6), y) * (0.5 + fres) + vec3(0.3, 1.0, 1.0) * caust * 0.25;
        c += vec3(0.4, 1.0, 1.0) * uPulse * 0.6;
        gl_FragColor = vec4(c, 0.32 + fres * 0.35);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  fluid.position.set(0, J.y + 0.12 + (H - 0.08) / 2, 0); fluid.renderOrder = 3; lab.add(fluid);

  const glass = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.02, R + 0.02, H + 0.05, 96, 1, true), new THREE.ShaderMaterial({
    vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vW;
      void main(){
        vec3 V = normalize(cameraPosition - vW); vec3 N = normalize(vN);
        float fres = pow(1.0 - abs(dot(N, V)), 3.0);
        // two vertical highlights, like studio softboxes reflected in curved glass
        float a = atan(N.z, N.x);
        float hl = smoothstep(0.06, 0.0, abs(a - 0.9)) * 0.9 + smoothstep(0.03, 0.0, abs(a - 1.25)) * 0.5 + smoothstep(0.1, 0.0, abs(a + 2.2)) * 0.25;
        vec3 c = vec3(0.7, 0.95, 1.0) * (fres * 0.9 + hl);
        gl_FragColor = vec4(c, clamp(fres * 0.6 + hl * 0.6, 0.0, 1.0));
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }));
  glass.position.set(0, J.y + 0.12 + (H + 0.05) / 2 - 0.02, 0); glass.renderOrder = 4; lab.add(glass);

  // the brain, floating
  const brain = makeBrain();
  brain.group.scale.setScalar(0.3);
  brain.group.position.set(0, J.y + 0.62, 0);
  brain.group.rotation.y = -0.6;
  lab.add(brain.group);

  // neurons firing: points scattered over the cortex that flash
  const NP = 900;
  const npos = new Float32Array(NP * 3), nseed = new Float32Array(NP);
  const bp = brain.geo.attributes.position;
  for (let i = 0; i < NP; i++) { const k = Math.floor(Math.random() * bp.count); npos.set([bp.getX(k) * 1.01, bp.getY(k) * 1.01, bp.getZ(k) * 1.01], i * 3); nseed[i] = Math.random(); }
  const ng = new THREE.BufferGeometry(); ng.setAttribute("position", new THREE.BufferAttribute(npos, 3)); ng.setAttribute("aSeed", new THREE.BufferAttribute(nseed, 1));
  const nmat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uRate: { value: 0.3 }, uColor: { value: new THREE.Color(0.5, 1.6, 2.0) }, uPx: { value: Math.min(devicePixelRatio, 1.5) } },
    vertexShader: `attribute float aSeed; uniform float uTime, uRate, uPx; varying float vA;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
        float ph = fract(uTime * (0.3 + aSeed * 0.9) + aSeed * 13.0);
        vA = smoothstep(1.0 - uRate * 0.25, 1.0, 1.0 - abs(ph - 0.5) * 2.0);
        gl_PointSize = (2.0 + 4.0 * vA) * uPx * (2.0 / -mv.z); }`,
    fragmentShader: `uniform vec3 uColor; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA; gl_FragColor = vec4(uColor * a, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const neurons = new THREE.Points(ng, nmat);
  brain.group.children[0].add(neurons);

  // electrodes from the lid down into the brain
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x9aa4aa, roughness: 0.3, metalness: 1.0 });
  const tipMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 1.8, 2.2), toneMapped: false });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const tip = new THREE.Vector3(Math.cos(a) * 0.12, J.y + 0.78, Math.sin(a) * 0.1);
    const top = new THREE.Vector3(Math.cos(a) * 0.32, J.y + H + 0.12, Math.sin(a) * 0.32);
    const c = new THREE.CatmullRomCurve3([top, top.clone().lerp(tip, 0.5).add(new THREE.Vector3(0, 0.05, 0)), tip]);
    lab.add(new THREE.Mesh(new THREE.TubeGeometry(c, 20, 0.0045, 6), wireMat));
    const t = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), tipMat); t.position.copy(tip); lab.add(t);
  }

  // the machine, and cables that carry pulses of light
  const rack = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.9, 0.7), dark); rack.position.set(-2.6, 0.95, -0.6); lab.add(rack);
  const ledN = 72;
  const leds = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.035, 0.012), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), ledN);
  const m4 = new THREE.Matrix4(), ledCol = new THREE.Color();
  for (let i = 0; i < ledN; i++) { m4.makeTranslation(-2.6 - 0.32 + (i % 8) * 0.09, 0.4 + Math.floor(i / 8) * 0.15, -0.6 + 0.352); leds.setMatrixAt(i, m4); leds.setColorAt(i, ledCol.setRGB(0.2, 1.4, 1.8)); }
  lab.add(leds);
  const cableMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPulse: { value: 0 }, uPulseColor: { value: new THREE.Color(0.4, 1.8, 2.2) } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; void main(){ vUv = uv; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime, uPulse; uniform vec3 uPulseColor; varying vec2 vUv; varying vec3 vN;
      void main(){
        float shade = 0.15 + 0.35 * max(0.0, dot(vN, normalize(vec3(0.3, 1.0, 0.5))));
        vec3 c = vec3(0.04, 0.05, 0.06) * (1.0 + shade * 3.0);
        float idle = smoothstep(0.03, 0.0, abs(fract(vUv.x * 2.0 - uTime * 0.25) - 0.5) - 0.47) * 0.4;
        float sig = smoothstep(0.06, 0.0, abs(vUv.x - uPulse)) * step(0.001, uPulse) * step(uPulse, 0.999);
        c += uPulseColor * (idle * 0.4 + sig * 3.0);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  for (let i = 0; i < 4; i++) {
    const start = new THREE.Vector3(-2.3, 1.5 - i * 0.12, -0.3 + i * 0.05);
    const end = new THREE.Vector3(Math.cos(i * 1.6) * 0.3, J.y + H + 0.22, Math.sin(i * 1.6) * 0.3);
    const curve = new THREE.CubicBezierCurve3(start, start.clone().add(new THREE.Vector3(0.6, -0.9, 0.4)), end.clone().add(new THREE.Vector3(-0.4, 0.9, 0)), end);
    lab.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.022, 8), cableMat));
  }

  // bubbles rising through the fluid
  const BN = 160;
  const bpos = new Float32Array(BN * 3), bsp = new Float32Array(BN);
  for (let i = 0; i < BN; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * (R - 0.06); bpos.set([Math.cos(a) * r, J.y + 0.15 + Math.random() * (H - 0.15), Math.sin(a) * r], i * 3); bsp[i] = 0.05 + Math.random() * 0.12; }
  const bg = new THREE.BufferGeometry(); bg.setAttribute("position", new THREE.BufferAttribute(bpos, 3));
  const bubbles = new THREE.Points(bg, new THREE.ShaderMaterial({
    uniforms: { uPx: { value: Math.min(devicePixelRatio, 1.5) } },
    vertexShader: `uniform float uPx; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uPx * 14.0 / -mv.z; }`,
    fragmentShader: `void main(){ vec2 p = gl_PointCoord - 0.5; float d = length(p); float ring = smoothstep(0.5, 0.42, d) * smoothstep(0.3, 0.45, d); float hl = smoothstep(0.14, 0.0, length(p - vec2(-0.14, -0.14)));
      float a = ring * 0.6 + hl; gl_FragColor = vec4(vec3(0.7, 1.0, 1.0) * a, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  bubbles.renderOrder = 5; lab.add(bubbles);

  // the hologram: a live picture of the room, floating above the jar
  const rt = new THREE.WebGLRenderTarget(640, 360, { type: THREE.HalfFloatType });
  const holoMat = new THREE.ShaderMaterial({
    uniforms: { tRoom: { value: rt.texture }, uTime: { value: 0 }, uAmt: { value: 0 }, uRain: { value: 0 }, uPain: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D tRoom; uniform float uTime, uAmt, uRain, uPain; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){
        vec2 uv = vUv;
        float jit = (h(vec2(floor(uv.y * 90.0), floor(uTime * 12.0))) - 0.5) * 0.004;
        uv.x += jit;
        vec3 room = texture2D(tRoom, uv).rgb;
        room = room / (1.0 + room);                                         // keep the fire from blowing out
        // rain: streaks falling over the picture, a cold signal
        vec2 rp = vec2(uv.x * 80.0, uv.y * 6.0 + uTime * 4.0);
        float drop = step(0.93, h(floor(rp))) * smoothstep(0.0, 0.7, fract(rp.y)) * uRain;
        room = mix(room, room * vec3(0.6, 0.7, 0.9), uRain * 0.5) + vec3(0.6, 0.8, 1.0) * drop * 0.5;
        room = mix(room, room * vec3(1.4, 0.4, 0.35) + vec3(0.25, 0.0, 0.0), uPain);
        float scan = 0.82 + 0.18 * sin(uv.y * 600.0 - uTime * 6.0);
        float edge = smoothstep(0.0, 0.04, uv.x) * smoothstep(1.0, 0.96, uv.x) * smoothstep(0.0, 0.05, uv.y) * smoothstep(1.0, 0.95, uv.y);
        float flick = 0.92 + 0.08 * sin(uTime * 37.0) * sin(uTime * 5.3);
        vec3 c = room * scan * flick * 1.5 + vec3(0.2, 0.9, 1.0) * 0.06;
        float frame = (1.0 - smoothstep(0.0, 0.006, min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y)))) * 0.9;
        c += vec3(0.4, 1.4, 1.8) * frame;
        float a = (edge * 0.92 + frame) * uAmt;
        gl_FragColor = vec4(c * uAmt, a);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  const holo = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.08), holoMat);
  holo.position.set(0, J.y + H + 1.15, -0.15);
  holo.rotation.x = -0.12;
  lab.add(holo);
  // a faint beam rising from the lid to the picture
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.18, 0.75, 48, 1, true), new THREE.ShaderMaterial({
    uniforms: { uAmt: { value: 0 }, uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uAmt, uTime; varying vec2 vUv; void main(){ float a = smoothstep(0.0, 1.0, 1.0 - vUv.y) * 0.12 * uAmt * (0.8 + 0.2 * sin(vUv.x * 60.0 + uTime * 3.0)); gl_FragColor = vec4(vec3(0.4, 1.0, 1.0) * a, a); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }));
  beam.position.set(0, J.y + H + 0.6, -0.08); lab.add(beam);

  // lights: a cold key from above, a teal rim, the jar's own glow
  const key = new THREE.SpotLight(0xdff6ff, 60, 12, 0.5, 0.6, 1.5); key.position.set(0.6, 4.5, 1.5); key.target.position.copy(J).add(new THREE.Vector3(0, 0.5, 0)); lab.add(key, key.target);
  const rim = new THREE.PointLight(0x37d0ff, 6, 6, 1.5); rim.position.set(-1.2, 1.8, -1.2); lab.add(rim);
  const glow = new THREE.PointLight(0x44e6ff, 3, 3, 1.8); glow.position.set(0, J.y + 0.6, 0); lab.add(glow);
  const fill = new THREE.HemisphereLight(0x19343c, 0x050607, 0.6); lab.add(fill);

  // ---------------------------------------------------------------- the signals
  let pulseTl: gsap.core.Timeline | null = null;
  function signal(color = new THREE.Color(0.4, 1.8, 2.2)) {
    cableMat.uniforms.uPulseColor.value.copy(color);
    pulseTl?.kill();
    const tl = (pulseTl = gsap.timeline());
    tl.fromTo(cableMat.uniforms.uPulse, { value: 0.001 }, { value: 0.998, duration: 0.9, ease: "power1.in" });
    tl.add(() => {
      gsap.fromTo((fluid.material as THREE.ShaderMaterial).uniforms.uPulse, { value: 1 }, { value: 0, duration: 1.2 });
      gsap.fromTo(nmat.uniforms.uRate, { value: 3.5 }, { value: 0.3, duration: 2.0, ease: "power2.out" });
      gsap.fromTo(glow, { intensity: 14 }, { intensity: 3, duration: 1.4 });
    });
    return tl;
  }
  function pain() {
    signal(new THREE.Color(2.2, 0.4, 0.3)).add(() => {
      gsap.fromTo(holoMat.uniforms.uPain, { value: 1 }, { value: 0, duration: 1.6, ease: "power2.out" });
      gsap.fromTo(brain.mat.emissive, { r: 0.6, g: 0.05, b: 0.02 }, { r: 0, g: 0, b: 0, duration: 1.6 });
      nmat.uniforms.uColor.value.setRGB(2.2, 0.5, 0.3);
      gsap.delayedCall(1.6, () => nmat.uniforms.uColor.value.setRGB(0.5, 1.6, 2.0));
    });
  }

  const roomCam = new THREE.PerspectiveCamera(44, 16 / 9, 0.05, 60);
  roomCam.position.set(2.55, 1.45, 2.9); roomCam.lookAt(-0.15, 0.85, -1.0);

  return {
    lab, holo, holoMat, brain, fluid, rt, roomCam, signal, pain,
    amount: { value: 0 },
    camAt: { pos: new THREE.Vector3(40 + 2.2, 2.3, 3.6), target: new THREE.Vector3(40, 1.9, -0.1) },
    update(t: number, dt: number) {
      if (!lab.visible) return;
      (fluid.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      holoMat.uniforms.uTime.value = t; holoMat.uniforms.uAmt.value = this.amount.value;
      (beam.material as THREE.ShaderMaterial).uniforms.uAmt.value = this.amount.value; (beam.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
      nmat.uniforms.uTime.value = t;
      cableMat.uniforms.uTime.value = t;
      brain.group.position.y = J.y + 0.62 + Math.sin(t * 0.7) * 0.02;
      brain.group.rotation.y = -0.6 + Math.sin(t * 0.23) * 0.15;
      holo.position.y = J.y + H + 1.15 + Math.sin(t * 0.9) * 0.015;
      for (let i = 0; i < BN; i++) { bpos[i * 3 + 1] += bsp[i] * dt; if (bpos[i * 3 + 1] > J.y + H) bpos[i * 3 + 1] = J.y + 0.15; }
      bg.attributes.position.needsUpdate = true;
      if (Math.random() < 0.3) { const i = Math.floor(Math.random() * ledN); leds.setColorAt(i, ledCol.setRGB(Math.random() < 0.15 ? 2.0 : 0.15, Math.random() < 0.5 ? 1.6 : 0.3, 1.8)); leds.instanceColor!.needsUpdate = true; }
    },
    /** Draw the room into the hologram. Called by the stage before its main render. */
    renderRoom(renderer: THREE.WebGLRenderer, scene: THREE.Scene, setState: () => void) {
      if (!lab.visible || this.amount.value <= 0.001) return;
      const was = lab.visible;
      lab.visible = false;
      setState();
      renderer.setRenderTarget(rt);
      renderer.render(scene, roomCam);
      renderer.setRenderTarget(null);
      lab.visible = was;
    },
  };
}
